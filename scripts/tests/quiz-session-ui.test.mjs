import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {saveQuizAttempt,readQuizProgress} from '../../lib/wordbook-quiz.js';
import {createWordbookQuizUI} from '../../public/wordbook-quiz-ui.js';
import {readQuizSession,saveQuizSession,listQuizSessions,canonicalQuizAttempt} from '../../lib/quiz-session.js';
class DB{constructor(){this.sql=new DatabaseSync(':memory:');for(const name of readdirSync(new URL('../../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())this.sql.exec(readFileSync(new URL('../../drizzle/'+name,import.meta.url),'utf8'));}prepare(sql){const db=this.sql;return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})};}};}}
class Bucket{constructor(){this.rows=new Map();}async get(key){const data=this.rows.get(key);return data?{json:async()=>JSON.parse(data)}:null;}async put(key,value,options){if(options.onlyIf?.etagDoesNotMatch==='*'&&this.rows.has(key))return null;this.rows.set(key,value);return {etag:'stored'};}}
const wait=async check=>{for(let i=0;i<200;i++){if(await check())return;await new Promise(resolve=>setTimeout(resolve,2));}assert.fail('UI sync state not reached');};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function createDevice(db,bucket,{disk=null}={}){
 const dom=new JSDOM('<main><section id="reading-wordbook-quiz"></section></main>',{url:'https://study.test'});dom.window.HTMLElement.prototype.scrollIntoView=function(){};
 if(disk)for(const [key,value] of disk)dom.window.localStorage.setItem(key,value);
 const main=dom.window.document.querySelector('main'),words=[{en:'cat',zh:'猫'},{en:'dog',zh:'狗'},{en:'book',zh:'书'},{en:'read',zh:'阅读'}];
 const request=async(url,options={})=>{
  if(url==='/api/reader/quiz'){if(options.method==='POST'){const input=await canonicalQuizAttempt(db,bucket,'A',JSON.parse(options.body));return {accountKey:'A',progress:await saveQuizAttempt(bucket,'A',input)};}return {accountKey:'A',progress:await readQuizProgress(bucket,'A')};}
  if(options.method==='POST'){const body=JSON.parse(options.body);assert.equal(body.accountKey,'A');return {accountKey:'A',...await saveQuizSession(db,bucket,'A',body.draft),serverTime:Date.now()};}
  const id=new URL(url,'https://test').searchParams.get('session');return {accountKey:'A',...await readQuizSession(db,bucket,'A',id),sessions:await listQuizSessions(db,'A'),serverTime:Date.now()};
 };
 const ui=createWordbookQuizUI({main,esc:escape,getAccountKey:()=> 'A',getWords:()=>words,getFilteredWords:()=>words,prepareWord:word=>word,request,isActive:()=>true,toast(){},stopSpeech(){},speakQuestion(){}});
 const root=()=>main.querySelector('#reading-wordbook-quiz'),emit=(selector,type)=>root().querySelector(selector).dispatchEvent(new dom.window.Event(type,{bubbles:true,cancelable:true}));
 return {dom,ui,root,emit,async open(){ui.update();await ui.load();},offline(){Object.defineProperty(dom.window.navigator,'onLine',{configurable:true,value:false});},online(){Object.defineProperty(dom.window.navigator,'onLine',{configurable:true,value:true});dom.window.dispatchEvent(new dom.window.Event('online'));},disk(){const result=[];for(let i=0;i<dom.window.localStorage.length;i++){const key=dom.window.localStorage.key(i);result.push([key,dom.window.localStorage.getItem(key)]);}return result;},close(){ui.invalidate();dom.window.close();}};
}
test('UI acceptance: B opens the same halfway quiz including answers, current question and unfinished typing',async()=>{
 const db=new DB(),bucket=new Bucket(),a=createDevice(db,bucket);let b;
 try{
  await a.open();a.emit('#wb-quiz-settings','submit');for(let i=0;i<2;i++){a.root().querySelector('#wb-quiz-answer').value='answer '+i;a.emit('#wb-quiz-answer-form','submit');a.root().querySelector('[data-wb-quiz="next"]').click();}
  const prompt=a.root().querySelector('.wb-quiz-prompt').textContent;a.root().querySelector('#wb-quiz-answer').value='half typed';a.emit('#wb-quiz-answer','input');a.root().querySelector('[data-wb-quiz="sync-draft"]').click();
  await wait(async()=>{const saved=await readQuizSession(db,bucket,'A');return saved.draft&&Object.keys(saved.draft.answers).length===2&&saved.draft.cursor.at===2;});
  b=createDevice(db,bucket);await b.open();assert.equal(b.root().querySelector('.wb-quiz-prompt').textContent,prompt);assert.equal(b.root().querySelector('#wb-quiz-answer').value,'half typed');assert.match(b.root().querySelector('.badge').textContent,/3 \/ 4/);assert.equal((await readQuizSession(db,bucket,'A')).draft.cursor.phase,'question');
 }finally{a.close();b?.close();}
});
test('UI offline refresh and online merge preserve all answered questions and use the latest same-question answer',async()=>{
 const db=new DB(),bucket=new Bucket(),a=createDevice(db,bucket);let b,refreshed;
 try{
  await a.open();a.emit('#wb-quiz-settings','submit');a.root().querySelector('[data-wb-quiz="sync-draft"]').click();await wait(async()=>!!(await readQuizSession(db,bucket,'A')).draft);b=createDevice(db,bucket);await b.open();
  a.offline();a.root().querySelector('#wb-quiz-answer').value='old offline answer';a.emit('#wb-quiz-answer-form','submit');const savedDisk=a.disk();a.close();refreshed=createDevice(db,bucket,{disk:savedDisk});refreshed.offline();refreshed.ui.update();assert.ok(refreshed.root().textContent.includes('old offline answer'));
  await new Promise(resolve=>setTimeout(resolve,3));b.root().querySelector('#wb-quiz-answer').value='latest B answer';b.emit('#wb-quiz-answer-form','submit');b.root().querySelector('[data-wb-quiz="sync-draft"]').click();await wait(async()=> (await readQuizSession(db,bucket,'A')).draft.answers[0]?.value==='latest B answer');
  refreshed.online();await wait(()=>refreshed.root().textContent.includes('latest B answer'));assert.ok(!refreshed.root().textContent.includes('old offline answer'));assert.equal(Object.keys((await readQuizSession(db,bucket,'A')).draft.answers).length,1);
 }finally{try{a.close();}catch{}b?.close();refreshed?.close();}
});

test('a cloud-resumed quiz finishes and saves one score using the canonical submitted answers',async()=>{
 const db=new DB(),bucket=new Bucket(),a=createDevice(db,bucket);let b;
 try{await a.open();a.emit('#wb-quiz-settings','submit');a.root().querySelector('#wb-quiz-answer').value='first answer';a.emit('#wb-quiz-answer-form','submit');a.root().querySelector('[data-wb-quiz="next"]').click();a.root().querySelector('[data-wb-quiz="sync-draft"]').click();await wait(async()=>Object.keys((await readQuizSession(db,bucket,'A')).draft?.answers??{}).length===1);
  b=createDevice(db,bucket);await b.open();for(let i=1;i<4;i++){b.root().querySelector('#wb-quiz-answer').value='answer '+i;b.emit('#wb-quiz-answer-form','submit');b.root().querySelector('[data-wb-quiz="next"]').click();}
  await wait(()=>b.root().querySelector('#wb-quiz-save-status')?.textContent.includes('已保存'));assert.equal((await readQuizProgress(bucket,'A')).rounds,1);assert.equal((await readQuizProgress(bucket,'A')).answered,4);b.root().querySelector('[data-wb-quiz="sync-draft"]').click();await wait(async()=> (await readQuizSession(db,bucket,'A')).draft===null);
 }finally{a.close();b?.close();}
});
