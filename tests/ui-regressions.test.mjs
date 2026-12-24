import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLearningUI} from '../public/upgrade-ui.js';
import {createCourseUI} from '../public/course-ui.js';
import {MODULE_VISIBILITY,visibleLessonRoute} from '../public/module-visibility.js';
import {guidedRoute} from '../public/guided-learning.js';
import {COURSE_KEYS} from '../public/curriculum-key.js';
import {freshState,applyOperation,validateOperation} from '../public/engine.js';
import {automaticSnapshot} from '../lib/cloud-assets.js';
import {bindSettings} from '../public/settings-events.js';
import {ensureLearning} from '../public/learning.js';
import {activityByDay} from '../public/activity.js';
const bank=JSON.parse(readFileSync(new URL('../public/data/training.json',import.meta.url),'utf8'));
function fixture(t){
 const elements=new Map(),listeners=new Map(),timers=new Map();let html='',active=true,s=freshState();const operations=[],messages=[];
 const element=(id,value='')=>{const el={id,value,checked:false,dataset:{},textContent:'',addEventListener(){},insertAdjacentHTML(){},scrollIntoView(){},focus(){},setAttribute(){},removeAttribute(){}};let content='',children=[];Object.defineProperty(el,'innerHTML',{configurable:true,get:()=>content,set:v=>{children.forEach(key=>elements.delete(key));content=v;children=[];for(const m of v.matchAll(/id="([^"]+)"/g)){const key='#'+m[1];children.push(key);elements.set(key,element(m[1]));}}});return el;};
 const main=element('main');Object.defineProperty(main,'innerHTML',{get:()=>html,set:v=>{html=v;elements.clear();for(const m of v.matchAll(/id="([^"]+)"/g))elements.set('#'+m[1],element(m[1]));}});
 const body=()=>elements.get('#training-body');
 const $=q=>{if(elements.has(q))return elements.get(q);if(q.startsWith('input[data-qid=')){const id=q.match(/data-qid="([^"]+)"/)[1];return elements.get('answer:'+id)??null;}return null;};
 const old={document:globalThis.document,window:globalThis.window,navigator:Object.getOwnPropertyDescriptor(globalThis,'navigator'),setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
 globalThis.document={hidden:false,querySelector:$,querySelectorAll:()=>[],addEventListener:(type,fn)=>{listeners.set(type,[...(listeners.get(type)??[]),fn]);}};
 globalThis.window={isSecureContext:true,addEventListener(){},MediaRecorder:undefined};Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
 globalThis.setTimeout=globalThis.setInterval=fn=>{const id=timers.size+1;timers.set(id,fn);return id;};globalThis.clearTimeout=globalThis.clearInterval=id=>timers.delete(id);
 t.after(()=>{globalThis.document=old.document;globalThis.window=old.window;if(old.navigator)Object.defineProperty(globalThis,'navigator',old.navigator);else delete globalThis.navigator;for(const k of ['setTimeout','clearTimeout','setInterval','clearInterval'])globalThis[k]=old[k];});
 const ctx={$,main,esc:String,toast:v=>messages.push(v),title:()=>'',getState:()=>s,getCloud:()=>({push:e=>operations.push(e)}),data:async()=>bank,detail:async()=>({}),getWords:()=>new Map(),getOrder:()=>[],openModal(){},closeModal(){},speak(){},stopSpeech(){},isActive:()=>active,navigate:async()=>true};
 const click=async(action,extra={},family='u')=>{const target={dataset:{[family+'Action']:action,...extra},closest:q=>q===`[data-${family}-action]`?target:null};for(const fn of listeners.get('click')??[])await fn({target});};
 const input=async(id,value,extra={})=>{const target=elements.get('#'+id)??element(id);target.value=value;target.dataset={...target.dataset,...extra};target.closest=q=>q==='#exercise-form'&&id.startsWith('answer:')?elements.get('#exercise-form'):null;for(const fn of listeners.get('input')??[])await fn({target});};
 return {ctx,elements,operations,messages,click,clickCourse:(action,extra)=>click(action,extra,'c'),input,body,main,set active(v){active=v;},get state(){return s;},set state(v){s=v;}};
}
test('Delayed course loading cannot paint over a page already left',async t=>{const f=fixture(t);let resolve;t.mock.method(globalThis,'fetch',()=>new Promise(r=>resolve=r));const ui=createCourseUI(f.ctx),rendering=ui.render();f.active=false;ui.invalidate?.();f.main.innerHTML='Settings page';resolve(Response.json({levels:[]}));await assert.doesNotReject(rendering);assert.equal(f.main.innerHTML,'Settings page');});
test('Delayed training data cannot overwrite a different practice tab',async t=>{const f=fixture(t);let resolve;f.ctx.data=()=>new Promise(r=>resolve=r);const ui=createLearningUI(f.ctx),rendering=ui.render('reading');await ui.render('quiz');const original=f.body().innerHTML;resolve(bank);await rendering;assert.equal(f.body().innerHTML,original);});
test('Leaving writing immediately queues its draft before debounce',async t=>{const f=fixture(t),ui=createLearningUI(f.ctx);await ui.render('writing');await f.input('writing-editor','My saved draft.',{uInput:'writing'});ui.beforeNavigate?.();assert.equal(Object.values(f.state.writing)[0]?.text,'My saved draft.');assert.equal(f.operations.filter(e=>e.type==='writing').length,1);});
test('Leaving a reading task immediately queues answers before debounce',async t=>{const f=fixture(t),ui=createLearningUI(f.ctx);f.ctx.navigate=async()=>{await ui.render();return true;};await ui.render('reading');const task=bank.readings[0];await f.click('open-task',{id:task.id,skill:'reading'});f.elements.set('#exercise-form',{});const q=task.questions[0];f.elements.set('answer:'+q.id,{value:'my answer'});await f.input('answer:'+q.id,'my answer');ui.beforeNavigate?.();assert.equal(f.state.practiceDrafts[task.id]?.answers[q.id],'my answer');});
test('The last exam section does not offer a next button that loops to section one',async t=>{const f=fixture(t),ui=createLearningUI(f.ctx);await ui.render('exam');await f.click('start-exam',{skill:'reading'});await f.click('exam-section',{section:String(bank.readings.length-1)});assert.doesNotMatch(f.body().innerHTML,/data-u-action="exam-next"/);assert.match(f.body().innerHTML,/data-u-action="submit-exam"/);});
test('Automatic backup lookup failure does not reject a successful state update',async()=>{const db={prepare(){throw Error('temporary lookup failure');}};const result=await automaticSnapshot(db,{},'test-user',{state:freshState(),revision:1});assert.match(result.warning,/学习记录已保存/);});
test('Voice changes immediately affect the current state after a cloud replacement',()=>{
 const fields=new Map(),handlers=new Map(),events=[];let current=freshState(),fills=0;
 const $=id=>{if(!fields.has(id))fields.set(id,{value:'',textContent:'',addEventListener:(type,fn)=>handlers.set(id+':'+type,fn)});return fields.get(id);};
 bindSettings({$,getState:()=>current,save:e=>events.push(e),toast(){},fillVoices(){fills++;}});
 current=structuredClone(current);handlers.get('#reading-mode:change')({target:{value:'follow'}});
 assert.equal(current.config.readingMode,'follow');
 current=structuredClone(current);handlers.get('#voice-select:change')({target:{value:'device-Zira'}});
 assert.equal(current.config.voiceURI,'device-Zira');assert.equal(events.at(-1).config.voiceURI,'device-Zira');assert.equal(fills,2);
 handlers.get('#speech-rate:input')({target:{value:'0.7'}});assert.equal(current.config.rate,.7);assert.equal($('#rate-label').textContent,'0.7×');
 handlers.get('#speech-rate:input')({target:{value:'0.65'}});assert.equal(current.config.rate,.65);assert.equal($('#rate-label').textContent,'0.65×');const restored=freshState();applyOperation(restored,events.at(-1));assert.equal(restored.config.rate,.65);
});
test('Course-only study counts as activity without inventing new words or minutes',()=>{
 const s=freshState();s.days['2026-10-10']={new:[],review:[],sentences:[],seconds:0,output:false};s.curriculum={attempts:{one:{day:'2026-10-09'}},outputs:{'a1-1':{speaking:{day:'2026-10-08',completed:true}}}};
 const rows=activityByDay(s);assert.deepEqual(rows.map(r=>r.day),['2026-10-09','2026-10-08']);assert.equal(rows[0].courseTests,1);assert.equal(rows[0].seconds,0);assert.equal(rows[0].new.length,0);assert.equal(rows[1].expressions,1);
});
test('Clearing a saved writing draft persists the empty edit',async t=>{const f=fixture(t),ui=createLearningUI(f.ctx);await ui.render('writing');await f.input('writing-editor','Original draft.',{uInput:'writing'});ui.beforeNavigate();await f.input('writing-editor','',{uInput:'writing'});ui.beforeNavigate();assert.equal(Object.values(f.state.writing)[0].text,'');});
test('An outstanding microphone request blocks navigation and duplicate requests',async t=>{
 const f=fixture(t);f.ctx.getReference=()=>'';t.mock.method(globalThis,'fetch',async()=>Response.json({recordings:[]}));const ui=createLearningUI(f.ctx);await ui.render('speaking');let resolve,calls=0,stopped=0;
 window.MediaRecorder=class {};navigator.mediaDevices={getUserMedia:()=>{calls++;return new Promise(r=>resolve=r);}};
 const requesting=f.click('record-start');assert.equal(ui.beforeNavigate(),false);assert.equal(ui.recordingPending,true);await f.click('record-start');assert.equal(calls,1);
 document.hidden=true;resolve({getTracks:()=>[{stop(){stopped++;}}]});await requesting;assert.equal(stopped,1);assert.equal(ui.recordingPending,false);assert.equal(ui.beforeNavigate(),true);
});
test('An open transcript marks a submitted listening task assisted before toggle dispatch',async t=>{
 const f=fixture(t),ui=createLearningUI(f.ctx);f.ctx.navigate=async()=>{await ui.render();return true;};await ui.render('listening');await f.click('open-task',{id:bank.listenings[0].id,skill:'listening'});f.elements.get('#transcript-reveal').open=true;await f.click('submit-task');assert.equal(f.operations.find(e=>e.type==='training').assisted,true);
});

test('focused training hides standalone modules and rejects direct entry while every vocabulary quiz remains available',async t=>{
 const f=fixture(t);f.ctx.moduleVisibility=MODULE_VISIBILITY;ensureLearning(f.state);
 f.state.writing.saved={text:'Keep my draft.'};f.state.speaking.saved={clipId:'keep-recording'};
 const snapshot=structuredClone(f.state),ui=createLearningUI(f.ctx);await ui.render('quiz');
 for(const id of ['listening','speaking','writing'])assert.doesNotMatch(f.main.innerHTML,new RegExp('data-tab="'+id+'"'));
 for(const kind of ['listen','meaning','spelling','cloze'])assert.match(f.body().innerHTML,new RegExp('data-kind="'+kind+'"'));
 const screen=f.main.innerHTML;
 for(const target of ['listening','speaking','writing','dictation','shadowing','output']){
  assert.equal(await ui.go(target),false);assert.equal(await ui.render(target),false);
 }
 assert.equal(f.main.innerHTML,screen);assert.deepEqual(f.state,snapshot);assert.equal(f.operations.length,0);
});

test('focused exam resumes and wrong-question links cannot reopen hidden listening; stored sessions and drafts survive',async t=>{
 const f=fixture(t);f.ctx.moduleVisibility=MODULE_VISIBILITY;ensureLearning(f.state);
 const id=crypto.randomUUID();f.state.exams[id]={sessionId:id,skill:'listening',startedAt:'2026-11-28T00:00:00Z',completed:false,answers:{keep:'answer'}};
 f.state.trainingMistakes.old={taskId:bank.listenings[0].id,questionId:'keep',skill:'listening',resolved:false};
 const snapshot=structuredClone(f.state),ui=createLearningUI(f.ctx);await ui.render('exam');
 assert.match(f.body().innerHTML,/data-skill="reading"/);assert.doesNotMatch(f.body().innerHTML,/data-skill="listening"|data-u-action="resume-exam"/);
 await f.click('resume-exam',{id});await f.click('start-exam',{skill:'listening'});assert.doesNotMatch(f.body().innerHTML,/id="exam-form"/);
 await ui.render('wrong');assert.doesNotMatch(f.body().innerHTML,/data-skill="listening"/);
 await f.click('open-task',{id:bank.listenings[0].id,skill:'listening'});assert.doesNotMatch(f.body().innerHTML,/id="exercise-form"/);
 assert.deepEqual(f.state,snapshot);assert.equal(f.operations.length,0);
});

test('course focus skips hidden next steps, hides tabs and history entry, and restores all original module screens when re-enabled',async t=>{
 const f=fixture(t),courseBank=JSON.parse(readFileSync(new URL('../public/curriculum-content.json',import.meta.url),'utf8'));
 t.mock.method(globalThis,'fetch',async()=>Response.json(courseBank));f.ctx.moduleVisibility=MODULE_VISIBILITY;ensureLearning(f.state);
 for(const skill of ['vocabulary','grammar']){const answers=Object.fromEntries(COURSE_KEYS['a1-1'][skill].map(q=>[q.id,q.answer]));applyOperation(f.state,validateOperation({id:crypto.randomUUID(),day:'2026-11-28',type:'courseTest',unitId:'a1-1',skill,answers,assisted:false}));}
 f.state.curriculum.drafts['a1-1:writing']={text:'Keep my course draft.',checks:[false,false,false]};
 f.state.curriculum.attempts.old={unitId:'a1-1',skill:'listening',day:'2026-11-27',correct:1,total:5};
 const snapshot=structuredClone(f.state);assert.equal(guidedRoute(f.state,courseBank).next.id,'listening');
 assert.equal(visibleLessonRoute(guidedRoute(f.state,courseBank),MODULE_VISIBILITY).next.id,'reading');
 const ui=createCourseUI(f.ctx);f.ctx.navigate=async()=>{await ui.render();return true;};await ui.go('reading');
 let section=f.elements.get('#course-body').innerHTML;
 for(const skill of ['listening','speaking','writing']){assert.doesNotMatch(section,new RegExp('data-skill="'+skill+'"'));assert.equal(await ui.go(skill),false);await f.clickCourse('skill',{skill});}
 await f.clickCourse('history',{id:'old'});assert.equal(f.elements.get('#course-body').innerHTML,section);
 assert.deepEqual(f.state,snapshot);assert.equal(f.operations.length,0);
 f.ctx.moduleVisibility={listening:true,speaking:true,writing:true};await ui.go('listening');
 section=f.elements.get('#course-body').innerHTML;for(const skill of ['listening','speaking','writing'])assert.match(section,new RegExp('data-skill="'+skill+'"'));
 assert.match(f.elements.get('#course-section').innerHTML,/播放完整听力/);assert.deepEqual(f.state,snapshot);
});

test('re-enabling practice switches restores the existing listening, speaking, and writing tabs and saved writing draft',async t=>{
 const f=fixture(t);f.ctx.moduleVisibility={...MODULE_VISIBILITY};const ui=createLearningUI(f.ctx);await ui.render('quiz');assert.equal(await ui.go('writing'),false);
 f.ctx.moduleVisibility={listening:true,speaking:true,writing:true};await ui.render('writing');
 for(const id of ['listening','speaking','writing'])assert.match(f.main.innerHTML,new RegExp('data-tab="'+id+'"'));
 assert.match(f.body().innerHTML,/id="writing-editor"/);await f.input('writing-editor','Restored writing still saves.',{uInput:'writing'});ui.beforeNavigate();assert.equal(Object.values(f.state.writing)[0].text,'Restored writing still saves.');
});
