import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createSessionClock,sessionFromView,viewFromSession,mergeSessions,validateSession,importLegacyDraft} from '../../public/quiz-session.js';
import {createQuizSessionSync} from '../../public/quiz-session-sync.js';
import {createWordbookQuestions} from '../../public/wordbook-quiz.js';
import {readQuizSession,saveQuizSession,listQuizSessions,canonicalQuizAttempt} from '../../lib/quiz-session.js';
class DB{
 constructor(){this.sqlite=new DatabaseSync(':memory:');for(const name of readdirSync(new URL('../../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())this.sqlite.exec(readFileSync(new URL('../../drizzle/'+name,import.meta.url),'utf8'));}
 prepare(sql){const db=this.sqlite;return {bind(...args){return {async first(){return db.prepare(sql).get(...args);},async all(){return {results:db.prepare(sql).all(...args)};}};}};}
}

class Bucket{constructor(){this.rows=new Map();this.sequence=0;}async put(key,text,options={}){const existing=this.rows.get(key);if(options.onlyIf?.etagDoesNotMatch==='*'&&existing)return null;const row={text,etag:String(++this.sequence)};this.rows.set(key,row);return row;}async get(key){const row=this.rows.get(key);return row?{etag:row.etag,json:async()=>JSON.parse(row.text)}:null;}}
function makeQuiz(){return {sessionId:crypto.randomUUID(),sessionAccount:'A',questions:createWordbookQuestions([{en:'cat',zh:'猫'},{en:'dog',zh:'狗'},{en:'book',zh:'书'},{en:'read',zh:'阅读'},{en:'walk',zh:'步行'},{en:'figure out',zh:'弄明白'}],{mode:'spelling',limit:6,random:()=>.5}),at:0,answers:[],input:'',feedback:null,attempt:null,saveState:''};}
function submit(quiz,value){const q=quiz.questions[quiz.at],answer={...q,answer:value??q.en};quiz.answers=quiz.answers.filter(a=>a.key!==q.key);quiz.answers.push(answer);quiz.feedback=answer;quiz.input='';}
function next(quiz){quiz.at++;quiz.feedback=null;quiz.input='';}
const copy=value=>structuredClone(value);
test('per-question merging is commutative and keeps answers made on both devices',()=>{
 let time=Date.now(),aClock=createSessionClock('A',()=>time),bClock=createSessionClock('B',()=>time),quiz=makeQuiz();const initial=sessionFromView(quiz,null,aClock,{}),aView=viewFromSession(initial,'A'),bView=viewFromSession(initial,'A');
 submit(aView,'first-device');let a=sessionFromView(aView,initial,aClock,{});time+=100;bView.at=1;submit(bView,'second-device');let b=sessionFromView(bView,initial,bClock,{});
 const merged=mergeSessions(a,b);assert.deepEqual(merged,mergeSessions(b,a));assert.equal(Object.keys(merged.answers).length,2);assert.equal(merged.answers[0].value,'first-device');assert.equal(merged.answers[1].value,'second-device');assert.equal(viewFromSession(merged,'A').at,1);
});
test('same-question conflicts choose the latest actual answer without losing other answered questions',()=>{
 let time=Date.now(),clock=createSessionClock('A',()=>time),quiz=makeQuiz();const base=sessionFromView(quiz,null,clock,{});submit(quiz,'old');const old=sessionFromView(quiz,base,clock,{});
 time+=100;const b=viewFromSession(base,'A');submit(b,'new');next(b);submit(b,'additional');const latest=sessionFromView(b,base,createSessionClock('B',()=>time),{});
 const merged=mergeSessions(latest,old);assert.equal(merged.answers[0].value,'new');assert.equal(merged.answers[1].value,'additional');assert.deepEqual(mergeSessions(merged,old),merged);
});
test('unfinished input, question order and feedback phase use the same refresh/cross-device state',()=>{
 const clock=createSessionClock('A'),q=makeQuiz();let state=sessionFromView(q,null,clock,{});submit(q);state=sessionFromView(q,state,clock,{});assert.ok(viewFromSession(state,'A').feedback);next(q);q.input='part';state=sessionFromView(q,state,clock,{});
 const restored=viewFromSession(JSON.parse(JSON.stringify(state)),'A');assert.equal(restored.at,1);assert.equal(restored.input,'part');assert.equal(restored.answers.length,1);assert.deepEqual(restored.questions.map(q=>q.en),q.questions.map(q=>q.en));
});
test('different rounds and changed question sets cannot overwrite each other',()=>{
 const q=makeQuiz(),a=sessionFromView(q,null,createSessionClock('A'),{}),other=sessionFromView(makeQuiz(),null,createSessionClock('B'),{});assert.throws(()=>mergeSessions(a,other),/不同测验/);
 const changed=copy(a);changed.questions.reverse();assert.throws(()=>mergeSessions(a,changed),/题目/);
});
test('old local-only drafts migrate once with their existing ID, questions, inputs and answers',()=>{
 const q=makeQuiz();submit(q);next(q);q.input='unfinished';const migrated=importLegacyDraft({quiz:q,settings:{mode:'spelling',limit:6}},'A'),view=viewFromSession(migrated,'A');assert.equal(view.sessionId,q.sessionId);assert.equal(view.answers.length,1);assert.equal(view.input,'unfinished');assert.equal(view.at,1);assert.equal(migrated.cursor.stamp.time,0);
});
test('D1 compare-and-swap preserves simultaneous updates and the immutable question snapshot',async()=>{
 const db=new DB(),bucket=new Bucket(),q=makeQuiz(),clock=createSessionClock('A');let base=sessionFromView(q,null,clock,{});await saveQuizSession(db,bucket,'A',base);const a=viewFromSession(base,'A'),b=viewFromSession(base,'A');submit(a,'answer A');b.at=1;submit(b,'answer B');
 await Promise.all([saveQuizSession(db,bucket,'A',sessionFromView(a,base,clock,{})),saveQuizSession(db,bucket,'A',sessionFromView(b,base,createSessionClock('B'),{}))]);
 const result=await readQuizSession(db,bucket,'A');assert.equal(Object.keys(result.draft.answers).length,2);assert.deepEqual(result.draft.questions.map(q=>q.en),base.questions.map(q=>q.en));assert.equal(bucket.rows.size,1);assert.equal((await readQuizSession(db,bucket,'B')).draft,null);
});
test('idempotent uploads do not advance a revision and stale snapshots do not erase answers',async()=>{
 const db=new DB(),bucket=new Bucket(),q=makeQuiz(),clock=createSessionClock('A');const first=sessionFromView(q,null,clock,{});let result=await saveQuizSession(db,bucket,'A',first);assert.equal((await saveQuizSession(db,bucket,'A',first)).revision,result.revision);
 submit(q);const nextDraft=sessionFromView(q,first,clock,{});await saveQuizSession(db,bucket,'A',nextDraft);await saveQuizSession(db,bucket,'A',first);result=await readQuizSession(db,bucket,'A');assert.equal(Object.keys(result.draft.answers).length,1);
});
test('completed drafts cannot be resurrected by delayed offline uploads; late answers stay stored',async()=>{
 const db=new DB(),bucket=new Bucket(),q=makeQuiz(),clock=createSessionClock('A'),base=sessionFromView(q,null,clock,{});submit(q);q.attempt={id:q.sessionId,answers:q.answers};q.saveState='saved';const closed=sessionFromView(q,base,clock,{});await saveQuizSession(db,bucket,'A',closed);
 const late=viewFromSession(base,'A');late.at=1;submit(late,'late offline answer');await saveQuizSession(db,bucket,'A',sessionFromView(late,base,createSessionClock('B'),{}));
 assert.equal((await readQuizSession(db,bucket,'A')).draft,null);const stored=await readQuizSession(db,bucket,'A',q.sessionId);assert.ok(stored.draft.closed);assert.equal(Object.keys(stored.draft.answers).length,2);
});
test('adding the draft table and saving drafts preserves existing learning, favorites and score data',async()=>{
 const db=new DB(),bucket=new Bucket();db.sqlite.prepare("INSERT INTO learner_state(user_id,state_json,revision,updated_at,write_token) VALUES(?,?,?,?,?)").run('A','{"keep":"course and learning"}',9,'original','token');bucket.rows.set('reader-vocabulary/A/favorite.json',{text:'{"keep":"favorite"}',etag:'keep'});bucket.rows.set('reader-quiz/A/progress.json',{text:'{"rounds":12}',etag:'score'});
 await saveQuizSession(db,bucket,'A',sessionFromView(makeQuiz(),null,createSessionClock('A'),{}));assert.equal(db.sqlite.prepare('SELECT state_json,revision FROM learner_state WHERE user_id=?').get('A').revision,9);assert.equal(bucket.rows.get('reader-vocabulary/A/favorite.json').text,'{"keep":"favorite"}');assert.equal(bucket.rows.get('reader-quiz/A/progress.json').text,'{"rounds":12}');
});
function storage(){const data=new Map();return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
class Window extends EventTarget{constructor(){super();this.navigator={onLine:true};this.document=new EventTarget();this.document.visibilityState='visible';}setTimeout(fn,ms){const t=setTimeout(fn,ms);t.unref();return t;}clearTimeout(id){clearTimeout(id);}setInterval(fn,ms){const t=setInterval(fn,ms);t.unref();return t;}clearInterval(id){clearInterval(id);}}
function service(db,bucket,user='A',now=Date.now){return async(url,options={})=>{if(options.method==='POST'){const body=JSON.parse(options.body);assert.equal(body.accountKey,user);return {accountKey:user,...await saveQuizSession(db,bucket,user,body.draft),serverTime:now()};}const id=new URL(url,'https://test').searchParams.get('session');return {accountKey:user,...await readQuizSession(db,bucket,user,id),sessions:await listQuizSessions(db,user),serverTime:now()};};}
function client(db,bucket,{disk=storage(),now=Date.now,user='A',request=service(db,bucket,user,now)}={}){const window=new Window(),sync=createQuizSessionSync({getAccountKey:()=>user,storage:disk,request,ownerWindow:window,now});return {sync,window,disk};}
test('acceptance: device A stops halfway, device B resumes the same question with all answers intact',async()=>{
 const db=new DB(),bucket=new Bucket(),a=client(db,bucket),q=makeQuiz();await a.sync.load();a.sync.updateView(q,{});for(let i=0;i<3;i++){submit(q);a.sync.updateView(q,{});next(q);a.sync.updateView(q,{});}q.input='half typed';a.sync.updateView(q,{});await a.sync.flush();
 const b=client(db,bucket);await b.sync.load();const restored=b.sync.getView();assert.equal(restored.sessionId,q.sessionId);assert.equal(restored.at,3);assert.equal(restored.answers.length,3);assert.equal(restored.input,'half typed');assert.deepEqual(restored.questions.map(q=>q.en),q.questions.map(q=>q.en));a.sync.pause();b.sync.pause();
});
test('offline answers survive refresh and merge on reconnect without discarding device B answers',async()=>{
 const db=new DB(),bucket=new Bucket();let time=Date.now();const now=()=>time,a=client(db,bucket,{now}),q=makeQuiz();await a.sync.load();a.sync.updateView(q,{});await a.sync.flush();const b=client(db,bucket,{now});await b.sync.load();
 a.window.navigator.onLine=false;time+=100;submit(q,'offline A');a.sync.updateView(q,{});next(q);q.input='local pending';a.sync.updateView(q,{});
 const bq=b.sync.getView();bq.at=2;time+=100;submit(bq,'online B');b.sync.updateView(bq,{});await b.sync.flush();
 const restored=client(db,bucket,{disk:a.disk,now});restored.window.navigator.onLine=false;restored.sync.restore();assert.equal(restored.sync.getView().answers.length,1);assert.equal(restored.sync.getView().input,'local pending');restored.window.navigator.onLine=true;await restored.sync.flush();await restored.sync.pull();assert.equal(restored.sync.getView().answers.length,2);assert.equal(Object.keys((await readQuizSession(db,bucket,'A')).draft.answers).length,2);
 a.sync.pause();b.sync.pause();restored.sync.pause();
});
test('a save reply lost in transit retains the local outbox and safe retry recovers it',async()=>{
 const db=new DB(),bucket=new Bucket(),base=service(db,bucket);let fail=true;const a=client(db,bucket,{request:async(url,options)=>{const result=await base(url,options);if(fail&&options.method==='POST')throw Error('reply lost');return result;}});const q=makeQuiz();await a.sync.load();a.sync.updateView(q,{});await a.sync.flush();assert.ok(a.sync.getStatus().dirty>0);fail=false;await a.sync.flush();assert.equal(a.sync.getStatus().dirty,0);assert.equal((await readQuizSession(db,bucket,'A')).draft.sessionId,q.sessionId);a.sync.pause();
});
test('multiple independently created offline rounds remain separate and do not overwrite each other',async()=>{
 const db=new DB(),bucket=new Bucket(),a=client(db,bucket);a.window.navigator.onLine=false;await a.sync.load();a.sync.updateView(makeQuiz(),{});a.sync.updateView(makeQuiz(),{});a.window.navigator.onLine=true;await a.sync.flush();assert.equal((await listQuizSessions(db,'A')).length,2);a.sync.pause();
});
test('draft validation rejects foreign question IDs, unsupported modes and future clocks',()=>{
 const doc=sessionFromView(makeQuiz(),null,createSessionClock('A'),{});const invalid=copy(doc);invalid.answers['999']={value:'bad',stamp:doc.cursor.stamp};assert.throws(()=>validateSession(invalid));const future=copy(doc);future.cursor.stamp.time=Date.now()+400000;assert.throws(()=>validateSession(future),/时间/);const bad=copy(doc);bad.questions[0].mode='invented';assert.throws(()=>validateSession(bad));
});

test('final score snapshots are immutable while later offline answers are retained separately',async()=>{
 const db=new DB(),bucket=new Bucket(),q=makeQuiz(),clock=createSessionClock('A');const base=sessionFromView(q,null,clock,{});submit(q,'submitted answer');q.attempt={id:q.sessionId,answers:q.answers};let finished=sessionFromView(q,base,clock,{});await saveQuizSession(db,bucket,'A',finished);
 const late=viewFromSession(base,'A');submit(late,'later answer');const newer=sessionFromView(late,base,createSessionClock('B',()=>Date.now()+100),{});await saveQuizSession(db,bucket,'A',newer);
 const saved=await readQuizSession(db,bucket,'A',q.sessionId),view=viewFromSession(saved.draft,'A');assert.equal(saved.draft.answers[0].value,'later answer');assert.equal(view.answers[0].answer,'submitted answer');assert.equal(view.lateAnswers[0].answer,'later answer');
 const attempt=await canonicalQuizAttempt(db,bucket,'A',{id:q.sessionId,answers:[],requireCloudDraft:true});assert.equal(attempt.answers[0].answer,'submitted answer');
 const persistedAgain=sessionFromView({...view,saveState:'saved'},saved.draft,clock,{});assert.equal(persistedAgain.answers[0].value,'later answer','rendering/saving a result must never restamp an older graded answer');
});
test('new clients cannot publish unsynchronized scores but legacy score submissions remain compatible',async()=>{
 const db=new DB(),bucket=new Bucket(),input={id:crypto.randomUUID(),answers:[]};assert.deepEqual(await canonicalQuizAttempt(db,bucket,'A',input),input);await assert.rejects(canonicalQuizAttempt(db,bucket,'A',{...input,requireCloudDraft:true}),/先同步/);
});
test('clock stamps stay integral after odd-millisecond network time adjustment',()=>{
 const clock=createSessionClock('odd',()=>12345.5);assert.ok(Number.isSafeInteger(clock.stamp().time));const a=clock.stamp(),b=clock.stamp();assert.equal(a.time,b.time);assert.ok(b.seq>a.seq);
});

test('unchanged draft polls skip downloading the immutable question file',async()=>{
 const db=new DB(),bucket=new Bucket(),draft=sessionFromView(makeQuiz(),null,createSessionClock('A'),{}),saved=await saveQuizSession(db,bucket,'A',draft);let reads=0;const wrapped={get:async key=>{reads++;return bucket.get(key);}};
 const result=await readQuizSession(db,wrapped,'A',draft.sessionId,{knownRevision:saved.revision});assert.equal(result.unchanged,true);assert.equal(reads,0);
});
