import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {guidedRoute} from '../public/guided-learning.js';
import {freshState,validateOperation,applyOperation} from '../public/engine.js';
import {COURSE_KEYS} from '../public/curriculum-key.js';
import {rankVoices,chooseVoice,readingRate} from '../public/voice-choice.js';
import {speechChunks} from '../public/speech-chunks.js';
const bank=JSON.parse(fs.readFileSync(new URL('../public/curriculum-content.json',import.meta.url)));
const event=raw=>validateOperation({id:crypto.randomUUID(),day:'2026-10-10',...raw});
const pass=(s,skill)=>{const key=COURSE_KEYS['a1-1'][skill];const answers=Object.fromEntries(key.map(q=>[q.id,q.answer]));applyOperation(s,event({type:'courseTest',unitId:'a1-1',skill,answers,assisted:false}));};
test('A new learner gets one first lesson, then follows the six steps in learning order',()=>{
 const s=freshState();let route=guidedRoute(s,bank);assert.equal(route.unitId,'a1-1');assert.equal(route.next.id,'vocabulary');assert.equal(route.first,true);
 pass(s,'vocabulary');route=guidedRoute(s,bank);assert.equal(route.next.id,'grammar');assert.equal(route.first,false);
 pass(s,'grammar');assert.equal(guidedRoute(s,bank).next.id,'listening');
 pass(s,'listening');assert.equal(guidedRoute(s,bank).next.id,'reading');
 pass(s,'reading');assert.equal(guidedRoute(s,bank).next.id,'speaking');
 for(const skill of ['speaking','writing'])applyOperation(s,event({type:'courseOutput',unitId:'a1-1',skill,text:Array(60).fill('practice').join(' '),checks:[true,true,true]}));
 assert.equal(guidedRoute(s,bank).unitId,'a1-2');assert.equal(guidedRoute(s,bank).next.id,'vocabulary');
});
test('Drafts, failed tests and assisted listening do not advance the guided step',()=>{
 const s=freshState();applyOperation(s,event({type:'courseDraft',unitId:'a1-1',skill:'vocabulary',answers:{},assisted:false}));assert.equal(guidedRoute(s,bank).next.id,'vocabulary');
 pass(s,'vocabulary');pass(s,'grammar');const key=COURSE_KEYS['a1-1'].listening;applyOperation(s,event({type:'courseTest',unitId:'a1-1',skill:'listening',answers:Object.fromEntries(key.map(q=>[q.id,q.answer])),assisted:true}));assert.equal(guidedRoute(s,bank).next.id,'listening');
});
test('Free voice selection respects accent and manual choice while preferring quality indicators',()=>{
 const voices=[{name:'Basic',voiceURI:'basic',lang:'en-US',localService:true},{name:'UK Natural',voiceURI:'uk',lang:'en-GB',localService:false},{name:'US Natural',voiceURI:'us',lang:'en-US',localService:false}];
 assert.equal(rankVoices(voices)[0].voiceURI,'us');assert.equal(chooseVoice(voices,{voiceURI:'basic'}).voiceURI,'basic');assert.equal(chooseVoice(voices,{accent:'en-GB'}).voiceURI,'uk');assert.equal(chooseVoice(voices,{voiceURI:'unavailable-device-voice'}).voiceURI,'us');assert.equal(chooseVoice([],{}),null);
});
test('Follow mode remains slow and its selection survives cloud config validation',()=>{
 assert.equal(readingRate(1.3,'follow'),.8);assert.equal(readingRate(.6,'follow'),.6);assert.equal(readingRate(1.2),1.2);
 const e=event({type:'config',config:{readingMode:'follow'}});const s=freshState();applyOperation(s,e);assert.equal(s.config.readingMode,'follow');assert.throws(()=>event({type:'config',config:{readingMode:'invented'}}));
});
test('Sentence-aware speech keeps every word and never exceeds its chunk limit',()=>{
 for(const text of ['Short first sentence. '+Array(40).fill('another').join(' ')+'. The end.', 'x'.repeat(60)+'. '+'y'.repeat(190)+' done.']){const parts=speechChunks(text);assert.equal(parts.join(' ').replace(/\s+/g,' '),text.replace(/\s+/g,' '));assert.ok(parts.every(p=>p.length<=220));}
});
