import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createReadingWordbookUI} from '../../public/reader-wordbook-ui.js';
import {emptyQuizProgress,applyQuizAttempt,validateQuizAttempt} from '../../lib/wordbook-quiz.js';
const wait=async check=>{for(let i=0;i<200;i++){if(check())return;await new Promise(r=>setTimeout(r,2));}assert.fail('expected UI state not reached');};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function setup(overrides={}){
 const dom=new JSDOM('<main></main>',{url:'https://cihang.test'}),oldDocument=globalThis.document,oldFetch=globalThis.fetch;globalThis.document=dom.window.document;dom.window.HTMLElement.prototype.scrollIntoView=function(){};
 const main=document.querySelector('main'),state={account:'A',articleFailure:false,videoFailure:false,post:null,progress:emptyQuizProgress()},calls=[];
 const records=[{id:'video-1',sourceType:'video',title:'我的视频来源',updatedAt:'2026-01-01T00:00:00.000Z',entries:[{en:'cat',zh:'我亲自核对的释义',context:'The original cat.',meaningEdited:true}]},{id:'video-2',sourceType:'video',title:'TED',updatedAt:'2026-01-01T00:00:00.000Z',entries:[{en:'dog',zh:'狗',meaningEdited:true}]}];
 globalThis.fetch=async(url,options={})=>{calls.push({url,options});
  if(url==='/api/reader/words')return state.articleFailure?Response.json({error:'暂时中断'},{status:503}):Response.json({documents:[],cursor:null,accountKey:state.account});
  if(url==='/api/reader/vocabulary'&&options.method==='POST')return state.post?state.post(JSON.parse(options.body)):Response.json({document:{...records[0],updatedAt:'2026-01-01T00:00:01.000Z',entries:[{...records[0].entries[0],zh:JSON.parse(options.body).zh}]},accountKey:state.account});
  if(url==='/api/reader/vocabulary')return state.videoFailure?Response.json({error:'暂时中断'},{status:503}):Response.json({documents:records,cursor:null,accountKey:state.account});
  if(url==='/api/reader/quiz'&&options.method==='POST')return state.post?state.post(JSON.parse(options.body)):Response.json({progress:state.progress,accountKey:state.account});
  if(url==='/api/reader/quiz')return Response.json({progress:state.progress,accountKey:state.account});
  if(url==='/reader-forms.json')return Response.json({});
  if(url==='/dictionary/ca.json')return Response.json({cat:['词典生成的释义','','']});
  throw Error('unexpected '+url);
 };
 let current;const spawn=()=>{if(current)current.active=false;const status={active:true};const ctx={main,esc:escape,toast(){},title:(_a,_b,_c,actions)=>'<h1>阅读词本</h1>'+actions,getAccountKey:()=>state.account,getWords:()=>new Map(),isActive:()=>status.active,beforeLoad:async()=>true,speak(){},speakSlow(){},speakQuestion(){},stopSpeech(){}};status.ui=createReadingWordbookUI(ctx);current=status;return status.ui;};
 const emit=(target,type)=>target.dispatchEvent(new dom.window.Event(type,{bubbles:true,cancelable:true}));
 return {dom,main,state,calls,records,spawn,emit,async render(){const ui=spawn();await ui.render();await wait(()=>main.querySelector('#wb-quiz-settings'));return ui;},close(){current?.ui.invalidate();if(current)current.active=false;dom.window.close();globalThis.document=oldDocument;globalThis.fetch=oldFetch;}};
}
test('looking up an existing favorite preserves custom meaning and source; duplicate submits save once',async()=>{
 const h=await setup();try{await h.render();h.main.querySelector('#reading-lookup-query').value=' CAT ';h.emit(h.main.querySelector('#reading-lookup-form'),'submit');await wait(()=>h.main.querySelector('#reading-lookup-meaning'));
 assert.equal(h.main.querySelector('#reading-lookup-meaning').value,'我亲自核对的释义');assert.ok(h.main.querySelector('#reading-lookup-result').textContent.includes('我的视频来源'));
 let resolve,posted;h.state.post=body=>{posted=body;return new Promise(r=>resolve=r);};const form=h.main.querySelector('#reading-lookup-save');form.querySelector('textarea').value='新的已核对释义';h.emit(form,'submit');h.emit(form,'submit');await wait(()=>resolve);
 assert.equal(h.calls.filter(c=>c.options.method==='POST').length,1);assert.equal(posted.expectedUpdatedAt,h.records[0].updatedAt);assert.equal(posted.title,'我的视频来源');assert.equal(posted.context,'The original cat.');assert.equal(form.querySelector('textarea').readOnly,true);
 resolve(Response.json({document:{...h.records[0],updatedAt:'2026-01-01T00:00:01.000Z',entries:[{...h.records[0].entries[0],zh:posted.zh}]},accountKey:'A'}));await wait(()=>form.textContent.includes('已收藏到阅读词本'));assert.equal(form.querySelector('textarea').readOnly,false);
 }finally{h.close();}
});
test('one unavailable source does not hide working favorites or disable practice',async()=>{
 const h=await setup();try{h.state.articleFailure=true;await h.render();assert.equal(h.main.querySelectorAll('.reading-wordbook-card').length,2);assert.ok(h.main.querySelector('#reading-wordbook-notice').textContent.includes('部分收藏来源'));
 h.emit(h.main.querySelector('#wb-quiz-settings'),'submit');assert.ok(h.main.querySelector('#wb-quiz-answer'));
 }finally{h.close();}
});
test('a failed refresh keeps previously loaded favorites visible',async()=>{
 const h=await setup();try{await h.render();h.state.articleFailure=true;h.state.videoFailure=true;h.main.querySelector('[data-wb-action="refresh"]').click();await wait(()=>h.main.querySelector('#reading-wordbook-notice').textContent.includes('保留'));
 assert.equal(h.main.querySelectorAll('.reading-wordbook-card').length,2);assert.ok(h.main.querySelector('#wb-quiz-settings'));
 }finally{h.close();}
});
test('an unfinished quiz and pending score survive reload; a lost save response retries the same attempt safely',async()=>{
 const h=await setup();try{
  let ui=await h.render();h.dom.window.localStorage.setItem('existing-course-record','KEEP');h.emit(h.main.querySelector('#wb-quiz-settings'),'submit');h.main.querySelector('#wb-quiz-answer').value='unfinished';h.emit(h.main.querySelector('#wb-quiz-answer'),'input');const prompt=h.main.querySelector('.wb-quiz-prompt').textContent;ui.invalidate();
  ui=h.spawn();await ui.render();await wait(()=>h.main.querySelector('#wb-quiz-answer')?.value==='unfinished');assert.equal(h.main.querySelector('.wb-quiz-prompt').textContent,prompt);
  h.main.querySelector('#wb-quiz-answer').value='wrong';h.emit(h.main.querySelector('#wb-quiz-answer-form'),'submit');assert.equal(document.activeElement,h.main.querySelector('[data-wb-quiz="next"]'));
  const attemptIds=[];let loseResponse=true;h.state.post=body=>{attemptIds.push(body.id);h.state.progress=applyQuizAttempt(h.state.progress,validateQuizAttempt(body));if(loseResponse)return Response.json({error:'回复丢失'},{status:503});return Response.json({progress:h.state.progress,accountKey:'A'});};
  h.main.querySelector('[data-wb-quiz="finish"]').click();await wait(()=>h.main.querySelector('[data-wb-quiz="save"]'));ui.invalidate();ui=h.spawn();await ui.render();await wait(()=>h.main.querySelector('[data-wb-quiz="save"]'));loseResponse=false;h.main.querySelector('[data-wb-quiz="save"]').click();await wait(()=>h.main.querySelector('#wb-quiz-save-status').textContent.includes('已保存'));
  assert.equal(attemptIds.length,2);assert.equal(attemptIds[0],attemptIds[1]);assert.equal(h.state.progress.rounds,1);assert.equal(h.dom.window.localStorage.getItem('existing-course-record'),'KEEP');
 }finally{h.close();}
});
test('switching accounts never reuses another account favorites when the new read fails',async()=>{
 const h=await setup();try{let ui=await h.render();assert.equal(h.main.querySelectorAll('.reading-wordbook-card').length,2);ui.invalidate();h.state.account='B';h.state.videoFailure=true;ui=h.spawn();await ui.render();await wait(()=>h.main.querySelector('#reading-wordbook-notice').textContent.includes('部分'));
 assert.equal(h.main.querySelectorAll('.reading-wordbook-card').length,0);assert.ok(!h.main.querySelector('#reading-wordbook-list').textContent.includes('我亲自核对的释义'));
 }finally{h.close();}
});
test('conflict errors and refresh retain the user edit while loading the newer source version',async()=>{
 const h=await setup();try{await h.render();const card=[...h.main.querySelectorAll('.reading-wordbook-card')].find(c=>c.querySelector('h2').textContent==='cat');card.querySelector('[data-wb-action="edit"]').click();
 let form=h.main.querySelector('[data-wb-edit="cat"]');form.elements.meaning.value='我还没保存的输入';h.emit(form,'input');h.state.post=()=>Response.json({error:'另一台设备已更新，请刷新'},{status:409});h.emit(form,'submit');await wait(()=>form.textContent.includes('另一台设备'));
 assert.equal(form.elements.meaning.value,'我还没保存的输入');assert.equal(form.elements.meaning.readOnly,false);
 h.records[0].updatedAt='2026-01-01T00:00:01.000Z';h.records[0].entries[0].zh='另一台设备保存的版本';h.main.querySelector('[data-wb-action="refresh"]').click();await wait(()=>h.main.querySelector('[data-wb-edit="cat"]')&&h.main.querySelector('[data-wb-edit="cat"]')!==form);form=h.main.querySelector('[data-wb-edit="cat"]');assert.equal(form.elements.meaning.value,'我还没保存的输入');assert.equal(h.main.querySelectorAll('.reading-wordbook-card').length,2);
 }finally{h.close();}
});
