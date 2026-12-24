import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createCloudSpeechPlayer} from '../../public/cloud-speech.js';
import {createDeviceSpeechPlayer} from '../../public/device-speech.js';
import {createSpeechFallback} from '../../public/speech-fallback.js';
import {lookupDictionary,lookupReadingWord} from '../../public/reader-lookup.js';
import {requestJSON} from '../../public/request-json.js';
import {createQuizDraftStore} from '../../public/quiz-draft.js';
import {createWordbookQuestions} from '../../public/wordbook-quiz.js';
import {saveVocabulary,readVocabularyPage} from '../../lib/reader-vocabulary.js';

const audioFactory=()=>({src:'',pause(){},load(){},removeAttribute(){this.src='';},async play(){if(this.src.startsWith('blob:'))queueMicrotask(()=>this.onended?.());}});
const urls={createObjectURL:()=> 'blob:voice',revokeObjectURL(){}};
const voice={shortName:'en-US-AvaNeural',cloud:true};
const audioResponse=provider=>new Response(new Uint8Array(500),{headers:{'Content-Type':'audio/mpeg','X-Speech-Provider':provider}});
test('audio that never starts has a bounded timeout and pauses before falling back',async()=>{
 const audio=audioFactory();let paused=0;audio.pause=()=>paused++;audio.play=()=>new Promise(()=>{});
 const player=createCloudSpeechPlayer({createAudio:()=>audio,urlAPI:urls,fetchImpl:async()=>audioResponse('test'),startTimeoutMs:5});
 const result=await player.speak('hello',voice);assert.equal(result.ok,false);assert.ok(paused>0);player.stop();
});
test('audio that starts but never ends has a bounded playback timeout',async()=>{
 const audio=audioFactory();audio.play=async()=>{};
 const player=createCloudSpeechPlayer({createAudio:()=>audio,urlAPI:urls,fetchImpl:async()=>audioResponse('test'),playbackTimeoutMs:5});
 assert.equal((await player.speak('hello',voice)).ok,false);player.stop();
});
test('late stopped audio responses cannot change the provider label or start playing',async()=>{
 let resolve;const states=[];
 const player=createCloudSpeechPlayer({createAudio:audioFactory,urlAPI:urls,onStatus:(...args)=>states.push(args),fetchImpl:()=>new Promise(r=>resolve=r)});
 const pending=player.speak('old',voice);player.stop();resolve(audioResponse('old provider'));assert.equal((await pending).cancelled,true);assert.ok(!states.some(([kind])=>kind==='provider'||kind==='playing'));
});
test('cached audio restores its own provider and does not report playing after completion',async()=>{
 const states=[];let calls=0;
 const player=createCloudSpeechPlayer({createAudio:audioFactory,urlAPI:urls,onStatus:(...args)=>states.push(args),fetchImpl:async()=>{calls++;return audioResponse('dictionary voice');}});
 await player.speak('cache',voice);await player.speak('cache',voice,.65);await new Promise(r=>setImmediate(r));
 assert.equal(calls,1);assert.equal(states.filter(([kind])=>kind==='provider').length,2);assert.equal(states.at(-1)[0],'end');player.stop();
});
test('synchronous cloud exceptions still reach the device fallback',async()=>{
 let device=0;const player=createSpeechFallback({cloudPlayer:{speak(){throw Error('audio unavailable');}},devicePlayer:{async speak(){device++;return {ok:true};}},getBackupVoice:()=>voice});
 assert.equal((await player.speak({text:'hello',voice,lang:'en-US',rate:1})).ok,true);assert.equal(device,1);
});
test('a device utterance that never ends times out after starting',async()=>{
 class Utterance{constructor(text){this.text=text;}}
 const player=createDeviceSpeechPlayer({synthesis:{getVoices:()=>[],cancel(){},resume(){},speak(u){queueMicrotask(()=>u.onstart());}},Utterance,playbackTimeoutMs:5});
 assert.equal((await player.speak('hello')).ok,false);player.stop();
});
test('concurrent dictionary lookups share a shard while cancellation remains per query',async()=>{
 let calls=0,resolve;const fetchImpl=()=>{calls++;return new Promise(r=>resolve=r);},firstController=new AbortController();
 const first=lookupDictionary('concurrentalpha',{fetchImpl,signal:firstController.signal});const second=lookupDictionary('concurrentbeta',{fetchImpl});
 await new Promise(r=>setImmediate(r));firstController.abort();await assert.rejects(first,{name:'AbortError'});
 resolve(Response.json({concurrentalpha:['甲','',''],concurrentbeta:['乙','','']}));assert.equal((await second).zh,'乙');assert.equal(calls,1);
});
test('a cancelled cached dictionary query is still cancelled and cannot repaint stale results',async()=>{
 const signal=AbortSignal.abort();await assert.rejects(lookupDictionary('concurrentbeta',{signal}),{name:'AbortError'});
 await assert.rejects(lookupReadingWord('cat',{signal}),{name:'AbortError'});
});
test('GET retries transient failures but POST is never silently duplicated',async()=>{
 let calls=0;const fetchImpl=async()=>++calls===1?Response.json({error:'offline'},{status:503}):Response.json({ok:true});
 assert.equal((await requestJSON('/get',{}, {fetchImpl})).ok,true);assert.equal(calls,2);
 calls=0;await assert.rejects(requestJSON('/save',{method:'POST'},{fetchImpl}),/offline/);assert.equal(calls,1);
});
test('API timeouts and expired sign-in produce actionable errors without hanging',async()=>{
 await assert.rejects(requestJSON('/save',{method:'POST'},{timeoutMs:5,fetchImpl:(_,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))))}),/超时/);
 await assert.rejects(requestJSON('/identity',{}, {fetchImpl:async()=>Response.json({error:'unauthorized'},{status:401})}),/登录已过期/);
});
function memoryBucket(){const data=new Map();let id=0;return {data,async get(key){const row=data.get(key);return row?{etag:row.etag,json:async()=>structuredClone(row.value)}:null;},async put(key,text,options){const old=data.get(key);if(options.onlyIf?.etagMatches&&old?.etag!==options.onlyIf.etagMatches||options.onlyIf?.etagDoesNotMatch==='*'&&old)return null;const row={etag:String(++id),value:JSON.parse(text)};data.set(key,row);return row;},async list({prefix}){return {objects:[...data.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false};}};}
test('stale favorite edits cannot overwrite a newer meaning, title or original context',async()=>{
 const bucket=memoryBucket(),first=await saveVocabulary(bucket,'A',{en:'cat',zh:'猫',title:'Original',context:'A cat.',expectedUpdatedAt:null});
 const second=await saveVocabulary(bucket,'A',{en:'cat',zh:'我的新释义',title:'Original',context:'A cat.',expectedUpdatedAt:first.updatedAt});
 assert.ok(second.updatedAt>first.updatedAt);
 await assert.rejects(saveVocabulary(bucket,'A',{en:'cat',zh:'陈旧释义',title:'wrong',expectedUpdatedAt:first.updatedAt}),e=>e.status===409);
 const stored=(await readVocabularyPage(bucket,'A')).documents[0];assert.equal(stored.entries[0].zh,'我的新释义');assert.equal(stored.title,'Original');assert.equal(stored.entries[0].context,'A cat.');
});
test('retrying a successfully saved favorite after a lost response is idempotent',async()=>{
 const bucket=memoryBucket(),payload={en:'cat',zh:'猫',expectedUpdatedAt:null};const first=await saveVocabulary(bucket,'A',payload),again=await saveVocabulary(bucket,'A',payload);
 assert.equal(first.updatedAt,again.updatedAt);assert.equal(bucket.data.size,1);
});
test('simultaneous first-time favorite saves never silently overwrite each other',async()=>{
 const bucket=memoryBucket(),results=await Promise.allSettled([saveVocabulary(bucket,'A',{en:'cat',zh:'猫甲',expectedUpdatedAt:null}),saveVocabulary(bucket,'A',{en:'cat',zh:'猫乙',expectedUpdatedAt:null})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected'&&r.reason.status===409).length,1);assert.equal(bucket.data.size,1);
});
const draft=()=>({sessionId:crypto.randomUUID(),sessionAccount:'A',questions:createWordbookQuestions([{en:'cat',zh:'猫'}]),at:0,answers:[],feedback:null,attempt:null,input:'ca',saveState:''});
function memoryStorage(){const values=new Map([['unrelated-learning-record','KEEP']]);return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};}
test('quiz drafts survive refresh, stay account-scoped, and never clear unrelated learning records',()=>{
 const storage=memoryStorage();let account='A';const store=createQuizDraftStore({getAccountKey:()=>account,storage}),quiz=draft();assert.equal(store.save({quiz,settings:{mode:'spelling',scope:'all',limit:10}}),true);
 assert.equal(store.read().quiz.input,'ca');account='B';assert.equal(store.read(),null);store.clear(quiz.sessionId);account='A';assert.ok(store.read());store.clear(quiz.sessionId);assert.equal(store.read(),null);assert.equal(storage.getItem('unrelated-learning-record'),'KEEP');
});
test('restored pending quiz results keep their submission ID for safe retry',()=>{
 const storage=memoryStorage(),store=createQuizDraftStore({getAccountKey:()=> 'A',storage}),quiz=draft(),answer={...quiz.questions[0],answer:'wrong',correct:true};quiz.answers=[answer];quiz.feedback=answer;quiz.attempt={id:quiz.sessionId,answers:[answer]};quiz.saveState='saving';store.save({quiz});
 const restored=store.read().quiz;assert.equal(restored.saveState,'error');assert.equal(restored.answers[0].correct,false);assert.equal(restored.attempt.id,quiz.sessionId);
});
test('unavailable local storage returns a failure without deleting data',()=>{
 const store=createQuizDraftStore({getAccountKey:()=> 'A',storage:{getItem(){throw Error('blocked');},setItem(){throw Error('quota');},removeItem(){throw Error('blocked');}}});
 assert.equal(store.read(),null);assert.equal(store.save({quiz:draft()}),false);assert.doesNotThrow(()=>store.clear('id'));
});
test('large favorite sets generate bounded, unique meaningful choices',()=>{
 const rows=Array.from({length:10000},(_,i)=>({en:'word '+String.fromCharCode(97+i%26)+String.fromCharCode(97+Math.floor(i/26)%26)+String.fromCharCode(97+Math.floor(i/676)%26),zh:'释义 '+i}));
 const result=createWordbookQuestions(rows,{mode:'meaning',limit:200});assert.equal(result.length,200);assert.equal(new Set(result.map(q=>q.key)).size,200);for(const q of result){assert.equal(q.options.length,4);assert.ok(q.options.includes(q.zh));}
});
test('listening replay and slower actions preserve hidden answers in the real speech function',async()=>{
 const source=await readFile(new URL('../../public/app.js',import.meta.url),'utf8'),nodes=new Map(),calls=[];
 const {prepareSpeechText,englishLocale,preferDevicePronunciation}=await import('../../public/speech-language.js');
 const context={prepareSpeechText,englishLocale,preferDevicePronunciation,lastSpoken:null,speechToken:1,nativeSpeechActive:false,state:{config:{accent:'en-US',rate:1,readingMode:'normal'}},voices:[voice],stopSpeech(){context.speechToken++;},refreshVoices(){},chooseVoice:()=>voice,readingRate:(r,m)=>m==='follow'?Math.min(.8,r):r,$:selector=>{if(!nodes.has(selector))nodes.set(selector,{});return nodes.get(selector);},navigator:{},preferGestureSpeech:()=>false,speechQueue:{speak(input){calls.push(input);return Promise.resolve({ok:true});}},toast(){},updateSettings(_,{readingMode}){context.state.config.readingMode=readingMode;},save(){},setTimeout,clearTimeout};
 vm.createContext(context);vm.runInContext(source.slice(source.indexOf("function speak(text,lang='en'"),source.indexOf('\nasync function openSources()')),context);
 vm.runInContext("speak('secret answer','en',{hideText:true});",context);
 for(const [action,next] of [['speech-replay','cloud-speech-resume'],['speech-slower','stop']]){
  const start=source.indexOf("else if(a==='"+action+"')"),end=source.indexOf("\n else if(",start+1);assert.ok(start>0&&end>start);context.a=action;vm.runInContext(source.slice(start,end).replace(/^else /,''),context);
  assert.equal(nodes.get('#speech-text').textContent,'听音拼写 · 请凭声音作答');assert.equal(context.lastSpoken.options.hideText,true);
 }
 assert.equal(calls.at(-1).rate,.65);
});
