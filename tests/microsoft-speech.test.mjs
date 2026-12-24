import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeToken} from '../public/edge-token.js';
import {MICROSOFT_VOICES,microsoftEquivalent} from '../public/microsoft-voices.js';
import {chooseVoice} from '../public/voice-choice.js';
import {edgeMessages,audioFrame,synthesizeEdge} from '../lib/edge-tts.js';
import {createCloudSpeechPlayer} from '../public/cloud-speech.js';

test('v2 protocol matches the upstream Python test vector',async()=>{
 assert.equal(await edgeToken(1791900000000),'5F546AEBA6D1BF75-CB47F061F310028902E5F18F2301717FD3A7439129E80730643BC73362B7134F');
});
test('computers and phones automatically select the same cloud voice and selected accent',()=>{
 const native={name:'Ryan',voiceURI:'cihang-ai:Ryan',native:true,lang:'en-US'};
 for(const extra of [[],[native],[{name:'Google US English',lang:'en-US',voiceURI:'google'}]]){
  const voices=[...MICROSOFT_VOICES,...extra];
  assert.equal(chooseVoice(voices,{}).shortName,'en-US-AvaMultilingualNeural');
  assert.equal(chooseVoice(voices,{accent:'en-GB'}).shortName,'en-GB-SoniaNeural');
  assert.equal(chooseVoice(voices,{lang:'zh'}).shortName,'zh-CN-XiaoxiaoNeural');
 }
 assert.equal(chooseVoice([...MICROSOFT_VOICES,native],{voiceURI:native.voiceURI}),native);
 assert.equal(microsoftEquivalent('Microsoft Ava Multilingual Online (Natural) - English (United States)').shortName,'en-US-AvaMultilingualNeural');
 assert.equal(microsoftEquivalent('Microsoft Ava Online (Natural) - English (United States)').shortName,'en-US-AvaNeural');
});
test('untrusted text stays text in SSML, arbitrary voice strings cannot become markup',()=>{
 assert.match(edgeMessages('A & B <voice>','en-US-AvaMultilingualNeural')[1],/A &amp; B &lt;voice&gt;/);
 assert.throws(()=>edgeMessages('Hello',"x'/>"));
 assert.throws(()=>edgeMessages('x'.repeat(2401),'en-US-AvaNeural'));
});
function binaryFrame(body){const header=new TextEncoder().encode('Path:audio\r\nContent-Type:audio/mpeg\r\n'),bytes=new Uint8Array(2+header.length+body.length);new DataView(bytes.buffer).setUint16(0,header.length);bytes.set(header,2);bytes.set(body,2+header.length);return bytes;}
test('only audio bodies are appended; truncated frames are rejected',()=>{
 assert.deepEqual(audioFrame(binaryFrame(new Uint8Array([1,2,3]))),new Uint8Array([1,2,3]));
 assert.throws(()=>audioFrame(new Uint8Array([0,10,1])));
});
test('worker awaits asynchronous binary frames before ending and rejects partial connections',async()=>{
 const socket=new EventTarget();socket.accept=()=>{};socket.close=()=>{};socket.send=()=>{};
 const pending=synthesizeEdge('Hello','en-US-AvaNeural',{fetchImpl:async()=>({status:101,webSocket:socket}),timeoutMs:1000});
 await new Promise(r=>setImmediate(r));
 socket.dispatchEvent(new MessageEvent('message',{data:new Blob([binaryFrame(new Uint8Array([1,2,3]))])}));
 socket.dispatchEvent(new MessageEvent('message',{data:'Path:turn.end\r\n\r\n'}));
 assert.deepEqual(await pending,new Uint8Array([1,2,3]));
 const failed=synthesizeEdge('Hello','en-US-AvaNeural',{fetchImpl:async()=>({status:101,webSocket:socket}),timeoutMs:1000});
 await new Promise(r=>setImmediate(r));socket.dispatchEvent(new Event('close'));
 await assert.rejects(failed,/未完成/);
});
function fakeAudio(){return {src:'',playbackRate:1,pause(){},load(){},removeAttribute(){this.src='';},async play(){if(this.src.startsWith('blob:'))queueMicrotask(()=>this.onended?.());}};}
const urls={createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}};
test('replay and slower playback reuse the audio without resynthesis',async()=>{
 let calls=0;const audio=fakeAudio(),states=[];
 const player=createCloudSpeechPlayer({createAudio:()=>audio,urlAPI:urls,onStatus:k=>states.push(k),fetchImpl:async()=>{calls++;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/mpeg'}});}});
 await player.speak('Hello',MICROSOFT_VOICES[0],1);await player.speak('Hello',MICROSOFT_VOICES[0],.65);
 assert.equal(calls,1);assert.equal(audio.playbackRate,.65);assert.equal(states.filter(k=>k==='end').length,2);
});
test('a stopped request cannot start playback or report completion',async()=>{
 let resolve;const states=[],audio=fakeAudio();
 const player=createCloudSpeechPlayer({createAudio:()=>audio,urlAPI:urls,onStatus:k=>states.push(k),fetchImpl:()=>new Promise(r=>resolve=r)});
 const pending=player.speak('Hello',MICROSOFT_VOICES[0]);player.stop();resolve(new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/mpeg'}}));await pending;
 assert.equal(audio.src,'');assert.ok(!states.includes('playing'));assert.ok(!states.includes('end'));
});
test('service failures remain visible and do not announce completed speech',async()=>{
 const states=[];const player=createCloudSpeechPlayer({createAudio:fakeAudio,urlAPI:urls,onStatus:(k,m)=>states.push([k,m]),fetchImpl:async()=>Response.json({error:'暂不可用'},{status:502})});
 await player.speak('Hello',MICROSOFT_VOICES[0]);assert.deepEqual(states.at(-1),['error','暂不可用']);
});
test('mobile autoplay restrictions expose a resume action instead of losing the audio',async()=>{
 const states=[],audio=fakeAudio();let allowed=false;
 audio.play=async()=>{if(!audio.src.startsWith('blob:'))return;if(!allowed)throw Object.assign(Error('blocked'),{name:'NotAllowedError'});queueMicrotask(()=>audio.onended?.());};
 const player=createCloudSpeechPlayer({createAudio:()=>audio,urlAPI:urls,onStatus:k=>states.push(k),fetchImpl:async()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/mpeg'}})});
 const pending=player.speak('Hello',MICROSOFT_VOICES[0]);await new Promise(r=>setImmediate(r));assert.equal(states.at(-1),'paused');
 allowed=true;player.continuePlayback();await pending;assert.equal(states.at(-1),'end');
});
test('decoder or playback errors are reported without a false completion',async()=>{
 const states=[],audio=fakeAudio();audio.play=async()=>{if(audio.src.startsWith('blob:'))queueMicrotask(()=>audio.onerror?.());};
 const player=createCloudSpeechPlayer({createAudio:()=>audio,urlAPI:urls,onStatus:k=>states.push(k),fetchImpl:async()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/mpeg'}})});
 await player.speak('Hello',MICROSOFT_VOICES[0]);assert.equal(states.at(-1),'error');assert.ok(!states.includes('end'));
});
test('English word requests contain only original English text and are locked to English voices',async()=>{
 const {prepareSpeechText,englishLocale,preferDevicePronunciation}=await import('../public/speech-language.js');
 for(const word of ['tentative','colonel','epitome','entrepreneur','subtle']){assert.deepEqual(prepareSpeechText(word,'en'),{text:word});for(const name of ['en-US-AvaMultilingualNeural','en-GB-SoniaNeural']){const ssml=edgeMessages(word,name)[1];assert.ok(ssml.includes("xml:lang='"+name.slice(0,5)+"'"));assert.ok(ssml.includes('>'+word+'</prosody>'));assert.ok(!/[\u3400-\u9fff]/u.test(ssml));}}
 assert.ok(prepareSpeechText('tentative 暂定的 /ˈtentətɪv/','en').error);assert.equal(englishLocale('zh-CN'),'en-US');assert.equal(englishLocale('en-GB'),'en-GB');assert.equal(preferDevicePronunciation('Tentative','en'),true);assert.equal(preferDevicePronunciation('tentative','zh'),false);
});
test('device playback rejects a mismatched saved voice and uses an English voice for English speech',async()=>{
 const {createDeviceSpeechPlayer}=await import('../public/device-speech.js');let spoken;const voices=[{voiceURI:'saved',lang:'zh-CN',name:'Chinese'},{voiceURI:'en',lang:'en-US',name:'English'}];class U{constructor(text){this.text=text;}}const synth={getVoices:()=>voices,cancel(){},resume(){},speak(u){spoken=u;queueMicrotask(()=>{u.onstart();u.onend();});}};const player=createDeviceSpeechPlayer({synthesis:synth,Utterance:U});assert.equal((await player.speak('tentative',{lang:'en-US',voice:voices[0]})).ok,true);assert.equal(spoken.text,'tentative');assert.equal(spoken.voice.lang,'en-US');assert.equal(spoken.lang,'en-US');
});
