import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudSpeechPlayer} from '../../public/cloud-speech.js';
import {createDeviceSpeechPlayer} from '../../public/device-speech.js';
import {createSpeechFallback} from '../../public/speech-fallback.js';
import {createSpeechQueue,preferGestureSpeech} from '../../public/speech-queue.js';
const voice={cloud:true,shortName:'en-US-AvaNeural',name:'test',lang:'en-US'};
const response=text=>new Response(new Blob([text.repeat(160)]),{headers:{'Content-Type':'audio/mpeg'}});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const waitFor=async check=>{for(let i=0;i<100;i++){if(check())return;await tick();}assert.fail('speech state not reached');};
function fixture({autoEnd=true,blocked=false}={}){
 const requests=[],heard=[],states=[],blobs=new Map();let queue,serial=0,allowed=!blocked,active=null,overlaps=0;
 const audio={src:'',pause(){active=null;},load(){},removeAttribute(){this.src='';},async play(){if(!this.src.startsWith('blob:'))return;if(!allowed)throw Object.assign(Error('gesture required'),{name:'NotAllowedError'});if(active&&active!==this.src)overlaps++;active=this.src;heard.push(blobs.get(this.src));this.onplaying?.();if(autoEnd)queueMicrotask(()=>{active=null;this.onended?.();});}};
 const cloud=createCloudSpeechPlayer({createAudio:()=>audio,fetchImpl:(_url,options)=>new Promise(resolve=>requests.push({text:JSON.parse(options.body).text,signal:options.signal,resolve})),urlAPI:{createObjectURL:blob=>{const id='blob:'+ ++serial;blobs.set(id,blob);return id;},revokeObjectURL(){}},onStatus:(kind,message)=>queue.handle('cloud',kind,message)});
 let deviceCalls=0;const device={async speak(){deviceCalls++;return {ok:false};},stop(){},continuePlayback(){}};
 const fallback=createSpeechFallback({cloudPlayer:cloud,devicePlayer:device,getBackupVoice:()=>voice,onStatus:(kind,message)=>queue.notify(kind,message),retryDelayMs:0});
 queue=createSpeechQueue({player:fallback,cloudPlayer:cloud,devicePlayer:device,onState:(kind,message)=>states.push({kind,message})});
 return {queue,requests,heard,states,audio,allow(){allowed=true;},get overlaps(){return overlaps;},get deviceCalls(){return deviceCalls;}};
}
test('rapid repeated taps and word switches play only the latest requested word',async t=>{
 const f=fixture(),pending=[];t.after(()=>f.queue.stop());for(let i=0;i<12;i++)pending.push(f.queue.speak({text:'word '+i,voice,lang:'en-US',rate:1}));assert.equal(f.requests.length,12);
 for(let i=f.requests.length-1;i>=0;i--)f.requests[i].resolve(response(f.requests[i].text));const results=await Promise.all(pending);await tick();
 assert.equal(results.filter(r=>r?.ok).length,1);assert.equal(f.heard.length,1);assert.equal(f.deviceCalls,0);assert.equal(f.overlaps,0);assert.equal(f.queue.getState().state,'ended');f.queue.stop();
});
test('cancel while loading cannot start audio or a fallback after a late fetch finishes',async t=>{
 const f=fixture(),pending=f.queue.speak({text:'old word',voice,lang:'en-US',rate:1});t.after(()=>f.queue.stop());f.queue.stop();assert.equal(f.requests[0].signal.aborted,true);f.requests[0].resolve(response('old word'));assert.equal((await pending).cancelled,true);assert.equal(f.heard.length,0);assert.equal(f.deviceCalls,0);assert.equal(f.queue.getState().state,'cancelled');
});
test('switching a playing sentence stops it before the new word starts, without overlap',async t=>{
 const f=fixture({autoEnd:false}),first=f.queue.speak({text:'first sentence',voice,lang:'en-US',rate:1});t.after(()=>f.queue.stop());f.requests[0].resolve(response('first sentence'));await waitFor(()=>f.queue.getState().state==='playing');assert.equal(f.queue.getState().state,'playing');
 const second=f.queue.speak({text:'new word',voice,lang:'en-US',rate:.65});f.requests[1].resolve(response('new word'));await waitFor(()=>f.heard.length===2);assert.equal(f.audio.playbackRate,.65);assert.equal(f.overlaps,0);f.audio.onended?.();assert.equal((await first).cancelled,true);assert.equal((await second).ok,true);f.queue.stop();
});
test('page cancellation during a long segmented read prevents all remaining segments',async t=>{
 const f=fixture({autoEnd:false}),text=Array.from({length:1500},(_,i)=>'word'+i).join(' '),pending=f.queue.speak({text,voice,lang:'en-US',rate:1});assert.ok(f.requests[0].text.length<=1600);f.requests[0].resolve(response('segment'));await tick();f.queue.stop();assert.equal((await pending).cancelled,true);await tick();assert.equal(f.requests.length,1);assert.equal(f.overlaps,0);
});
test('long sentences are segmented without dropping or reordering any words',async t=>{
 const f=fixture(),text=Array.from({length:650},(_,i)=>'word'+i).join(' '),pending=f.queue.speak({text,voice,lang:'en-US',rate:.8});let answered=0;
 while(f.queue.getState().state!=='ended'){while(answered<f.requests.length){const req=f.requests[answered++];req.resolve(response('segment'));}await tick();}
 assert.equal((await pending).ok,true);assert.ok(f.requests.length>1);assert.equal(f.requests.map(r=>r.text).join(' '),text);assert.ok(f.requests.every(r=>r.text.length<=1600));f.queue.stop();
});
test('iOS autoplay rejection exposes a tap-to-resume action and resume does not duplicate audio',async t=>{
 const f=fixture({blocked:true}),pending=f.queue.speak({text:'hello',voice,lang:'en-US',rate:1});t.after(()=>f.queue.stop());f.requests[0].resolve(response('hello'));await waitFor(()=>f.queue.getState().state==='paused');assert.equal(f.queue.getState().state,'paused');assert.match(f.states.at(-1).message,/继续播放/);
 f.allow();f.queue.resume();f.queue.resume();assert.equal((await pending).ok,true);assert.equal(f.heard.length,1);f.queue.stop();
});
test('a paused iOS read can be cancelled before switching words; stale resume does nothing',async t=>{
 const f=fixture({blocked:true}),old=f.queue.speak({text:'old',voice,lang:'en-US',rate:1});t.after(()=>f.queue.stop());f.requests[0].resolve(response('old'));await waitFor(()=>f.queue.getState().state==='paused');f.queue.stop();f.queue.resume();assert.equal((await old).cancelled,true);f.allow();const current=f.queue.speak({text:'current',voice,lang:'en-US',rate:1});f.requests[1].resolve(response('current'));assert.equal((await current).ok,true);assert.equal(f.heard.length,1);f.queue.stop();
});
test('iOS Safari device speech starts in the original tap instead of an asynchronous continuation',async()=>{
 let activeTap=true,startedInTap=false,queue;
 class Utterance{constructor(text){this.text=text;}}
 const device=createDeviceSpeechPlayer({Utterance,synthesis:{getVoices:()=>[],cancel(){},resume(){},speak(u){startedInTap=activeTap;queueMicrotask(()=>{u.onstart();u.onend();});}},onStatus:(kind,message)=>queue.handle('device',kind,message)});
 const cloud={speak:async()=>{throw Error('should not use network');},stop(){},continuePlayback(){}},fallback=createSpeechFallback({cloudPlayer:cloud,devicePlayer:device,getBackupVoice:()=>voice,retryDelayMs:0});queue=createSpeechQueue({player:fallback,cloudPlayer:cloud,devicePlayer:device});
 const pending=queue.speak({text:'hello',voice,lang:'en-US',rate:1,preferDevice:true});activeTap=false;assert.equal(startedInTap,true);assert.equal((await pending).ok,true);assert.equal(preferGestureSpeech({userAgent:'Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/605.1.15'}),true);queue.stop();
});
test('a complete speech failure retries the chain only once and ends with an actionable error',async()=>{
 let cloudCalls=0,deviceCalls=0,queue;const states=[];
 const cloud={speak:async()=>{cloudCalls++;return {ok:false};},stop(){},continuePlayback(){}},device={speak:async()=>{deviceCalls++;return {ok:false};},stop(){},continuePlayback(){}},fallback=createSpeechFallback({cloudPlayer:cloud,devicePlayer:device,getBackupVoice:()=>voice,retryDelayMs:0,onStatus:(kind,message)=>queue.notify(kind,message)});queue=createSpeechQueue({player:fallback,cloudPlayer:cloud,devicePlayer:device,onState:(kind,message)=>states.push({kind,message})});
 assert.equal((await queue.speak({text:'hello',voice,lang:'en-US',rate:1})).ok,false);assert.equal(cloudCalls,2);assert.equal(deviceCalls,2);assert.equal(queue.getState().state,'error');assert.match(states.at(-1).message,/重试|再听/);queue.stop();
});
test('cancelling during automatic retry cannot resurrect an old word',async()=>{
 let queue,calls=0;const cloud={speak:async()=>{calls++;return {ok:false};},stop(){},continuePlayback(){}},device={speak:async()=>({ok:false}),stop(){},continuePlayback(){}},fallback=createSpeechFallback({cloudPlayer:cloud,devicePlayer:device,getBackupVoice:()=>voice,retryDelayMs:0,onStatus:kind=>{if(kind==='retrying')queue.stop();}});queue=createSpeechQueue({player:fallback,cloudPlayer:cloud,devicePlayer:device});assert.equal((await queue.speak({text:'old',voice,lang:'en-US',rate:1})).cancelled,true);assert.equal(calls,1);
});
test('device autoplay resume is single-flight and old gesture errors cannot pause a completed read',async t=>{
 let queue;const utterances=[];class Utterance{constructor(text){this.text=text;}}
 const device=createDeviceSpeechPlayer({Utterance,synthesis:{getVoices:()=>[],cancel(){},resume(){},speak(u){utterances.push(u);}},onStatus:(kind,message)=>queue.handle('device',kind,message)}),cloud={speak:async()=>({ok:false}),stop(){},continuePlayback(){}};
 const fallback=createSpeechFallback({cloudPlayer:cloud,devicePlayer:device,getBackupVoice:()=>voice,retryDelayMs:0});queue=createSpeechQueue({player:fallback,cloudPlayer:cloud,devicePlayer:device});t.after(()=>queue.stop());
 const pending=queue.speak({text:'tap me',voice,lang:'en-US',rate:1,deviceOnly:true});utterances[0].onerror({error:'not-allowed'});assert.equal(queue.getState().state,'paused');queue.resume();queue.resume();assert.equal(utterances.length,2);utterances[1].onstart();utterances[1].onend();assert.equal((await pending).ok,true);utterances[0].onerror({error:'not-allowed'});assert.equal(queue.getState().state,'ended');
});
test('switching device speech ignores late end/error/start events from the cancelled utterance',async t=>{
 let queue;const utterances=[];class Utterance{constructor(text){this.text=text;}}
 const device=createDeviceSpeechPlayer({Utterance,synthesis:{getVoices:()=>[],cancel(){},resume(){},speak(u){utterances.push(u);}},onStatus:(kind,message)=>queue.handle('device',kind,message)}),cloud={speak:async()=>({ok:false}),stop(){},continuePlayback(){}};
 queue=createSpeechQueue({player:createSpeechFallback({cloudPlayer:cloud,devicePlayer:device,getBackupVoice:()=>voice,retryDelayMs:0}),cloudPlayer:cloud,devicePlayer:device});t.after(()=>queue.stop());
 const first=queue.speak({text:'old',voice,lang:'en-US',rate:1,deviceOnly:true});utterances[0].onstart();const second=queue.speak({text:'new',voice,lang:'en-US',rate:1,deviceOnly:true});utterances[1].onstart();utterances[0].onend();utterances[0].onerror({error:'not-allowed'});utterances[0].onstart();assert.equal(queue.getState().state,'playing');utterances[1].onend();assert.equal((await first).cancelled,true);assert.equal((await second).ok,true);
});
