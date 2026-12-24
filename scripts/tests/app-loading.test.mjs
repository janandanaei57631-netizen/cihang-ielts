import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {freshState} from '../../public/engine.js';
import {lazyUI} from '../../public/lazy-ui.js';
const wait=async predicate=>{for(let i=0;i<250;i++){if(await predicate())return;await new Promise(resolve=>setTimeout(resolve,4));}assert.fail('app did not reach expected page');};
test('optional UI loaders run only on demand, share pending work, and recover from loading errors',async()=>{
 let calls=0,release;const ui=lazyUI(()=>{calls++;return new Promise(resolve=>release=resolve);},{beforeNavigate:()=>true,invalidate(){}});assert.equal(ui.beforeNavigate(),true);ui.invalidate();assert.equal(calls,0);const a=ui.ensure(),b=ui.ensure();await Promise.resolve();assert.equal(calls,1);release({render:()=>42});await Promise.all([a,b]);assert.equal(ui.render(),42);let failed=true;const retry=lazyUI(async()=>{if(failed)throw Error('offline');return {render:()=>7};});await assert.rejects(retry.ensure());failed=false;assert.equal(await retry.render(),7);
});
test('real app boots with essential data only and lazy navigation preserves course and account records',async()=>{
 const raw=await readFile(new URL('../../app/vocabulary-html.ts',import.meta.url),'utf8'),html=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,'')),dom=new JSDOM(html,{url:'https://cihang.test/'}),originals=new Map(),intervals=[];
 const set=(key,value)=>{originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});};
 dom.window.scrollTo=()=>{};dom.window.HTMLElement.prototype.scrollIntoView=function(){};dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
 for(const key of ['window','document','location','history','localStorage','navigator'])set(key,dom.window[key]);set('innerHeight',800);const originalInterval=globalThis.setInterval;set('setInterval',(...args)=>{const timer=originalInterval(...args);timer.unref();intervals.push(timer);return timer;});
 const calls=[],state=freshState();state.notes.V00002='existing note';const snapshot=JSON.stringify(state);
 set('fetch',async(url,options={})=>{calls.push({url:String(url),method:options.method??'GET'});
  if(url==='/api/identity')return Response.json({userId:'A',displayName:'test',email:'test@example.org'});
  if(url==='/api/state')return Response.json({accountKey:'A',state,revision:1});
  if(url==='/api/reader/words'||url==='/api/reader/vocabulary')return Response.json({documents:[],cursor:null,accountKey:'A'});
  if(url==='/api/reader/quiz/draft')return Response.json({accountKey:'A',draft:null,sessions:[],revision:0});
  if(url==='/api/reader/random')return Response.json({accountKey:'A',documents:[],unchanged:true});
  if(url==='/api/reader/quiz')return Response.json({progress:{rounds:0,answered:0,correct:0,words:{},days:{}},accountKey:'A'});
  try{return new Response(await readFile(new URL('../../public/'+String(url).replace(/^\//,''),import.meta.url)));}catch{return Response.json({error:'not found'},{status:404});}
 });
 const click=(selector)=>dom.window.document.querySelector(selector).click();
 try{await import('../../public/app.js');await wait(()=>dom.window.document.querySelector('[data-action="guided-start"]'));assert.ok(!calls.some(c=>/cefr-vocabulary|reader-forms|dictionary|\/api\/reader/.test(c.url)),'optional features must not hold up the first screen');
  const main=dom.window.document.querySelector('main');assert.match(main.textContent,/背单词，用阅读记得更牢/);assert.doesNotMatch(main.textContent,/练听力|练口语|练写作/);assert.ok(main.querySelector('[data-target="reader"]'));
  click('[data-page="reader-words"]');await wait(()=>dom.window.document.querySelector('#wb-quiz-settings'));assert.ok(calls.some(c=>c.url==='/api/reader/vocabulary'));
  assert.deepEqual([...main.querySelector('#wb-quiz-mode').options].map(o=>o.value),['spelling','meaning','listening','cloze','usage','mixed']);
  click('[data-page="more"]');await wait(()=>dom.window.document.querySelector('[data-target="audio-check"]'));click('[data-target="audio-check"]');await wait(()=>dom.window.document.querySelector('[data-audio-check="start"]'));
  assert.match(dom.window.document.querySelector('main').textContent,/未确认项不算通过/);
  click('[data-page="course"]');await wait(()=>dom.window.document.querySelector('#course-body'));click('[data-page="today"]');await wait(()=>dom.window.document.querySelector('[data-action="guided-start"]'));
  click('[data-page="more"]');await wait(()=>main.querySelector('[data-target="practice"]'));click('[data-target="practice"]');await wait(()=>main.querySelector('#training-body'));
  for(const id of ['listening','speaking','writing'])assert.equal(main.querySelector('[data-u-action="tab"][data-tab="'+id+'"]'),null);
  for(const kind of ['listen','meaning','spelling','cloze'])assert.ok(main.querySelector('[data-u-action="start-quiz"][data-kind="'+kind+'"]'));
  click('[data-page="more"]');await wait(()=>main.querySelector('[data-target="settings"]'));click('[data-target="settings"]');await wait(()=>main.querySelector('#cloud-backup-list'));
  assert.equal(main.querySelector('[data-u-action="open-speaking"]'),null);assert.ok(main.querySelector('[data-action="say"]'),'English speech must remain available');
  dom.window.location.hash='#speaking';await wait(()=>dom.window.location.hash==='#reader-words'&&main.querySelector('#wb-quiz-settings'));
  click('[data-page="progress"]');await wait(()=>dom.window.document.querySelector('.quiz-statistics'));assert.match(dom.window.document.querySelector('.quiz-statistics').textContent,/累计总数与可核对明细/);
  assert.equal(JSON.stringify(state),snapshot);assert.equal(calls.filter(c=>c.method!=='GET'&&c.url!=='/api/reader/random').length,0,'navigation must not write or reset learner data');
 }finally{for(const timer of intervals)clearInterval(timer);dom.window.close();for(const [key,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
});
