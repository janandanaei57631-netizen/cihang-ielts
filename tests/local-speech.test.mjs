import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseVoice} from '../public/voice-choice.js';
import {localSpeechRequest,localSpeechStatus} from '../public/local-speech.js';
import {freshState,validateOperation,applyOperation,validateBackup} from '../public/engine.js';

test('Mac AI is selected automatically for both accents, while explicit system voice remains usable',()=>{
 const voices=[{name:'Ryan',voiceURI:'cihang-ai:Ryan',native:true,lang:'en-US'},{name:'Daniel',voiceURI:'daniel',lang:'en-GB'},{name:'声音2',voiceURI:'apple-neural-premium',lang:'en-US'},{name:'Vivian',voiceURI:'cihang-ai:Vivian',native:true,lang:'zh-CN'}];
 for(const accent of ['en-US','en-GB'])assert.equal(chooseVoice(voices,{accent}).voiceURI,'cihang-ai:Ryan');
 assert.equal(chooseVoice(voices,{voiceURI:'daniel'}).voiceURI,'daniel');
 assert.equal(chooseVoice(voices,{lang:'zh'}).voiceURI,'cihang-ai:Vivian');
 assert.equal(chooseVoice(voices.slice(1),{}).voiceURI,'apple-neural-premium');
});
test('AI voice and expression survive cloud validation and backup import',()=>{
 const s=freshState();
 const e=validateOperation({id:crypto.randomUUID(),day:'2026-10-11',type:'config',config:{speechStyle:'expressive',voiceURI:'cihang-ai:Aiden'}});
 applyOperation(s,e);
 assert.equal(validateBackup(s,new Set()).config.speechStyle,'expressive');
 assert.throws(()=>validateOperation({...e,config:{speechStyle:'invalid'}}));
});
test('Stopped or replaced AI playback cannot change the current playback message',()=>{
 assert.equal(localSpeechStatus({kind:'end',id:'9'},10),null);
 assert.equal(localSpeechStatus({kind:'error',id:'9'},10),null);
 assert.match(localSpeechStatus({kind:'playing',id:'10'},10),/本地 AI/);
 const request=localSpeechRequest('Really?','en',{voiceURI:'cihang-ai:Ryan'},{accent:'en-GB',speechStyle:'warm',rate:.7},10);
 assert.deepEqual(request,{id:'10',text:'Really?',voice:'Ryan',lang:'English',accent:'en-GB',style:'warm',rate:.7});
});
