import test from 'node:test';
import assert from 'node:assert/strict';
import {createWordbookQuestions,clozePrompt,gradeQuizAnswer} from '../../public/wordbook-quiz.js';
import {validateQuizAttempt} from '../../lib/wordbook-quiz.js';
import {sessionFromView,validateSession,createSessionClock,viewFromSession} from '../../public/quiz-session.js';
const words=Array.from({length:12},(_,i)=>({en:['cat','dog','book','read','walk','write','talk','study','learn','listen','speak','think'][i],zh:'释义 '+i,context:'I like to '+['cat','dog','book','read','walk','write','talk','study','learn','listen','speak','think'][i]+' today.'}));
test('a mixed round rotates four modes at equal proportions and retains only supplied favorites',()=>{
 const questions=createWordbookQuestions(words,{mode:'mixed',limit:12,random:()=>.6}),counts={};for(const q of questions)counts[q.mode]=(counts[q.mode]??0)+1;assert.deepEqual(counts,{listening:3,cloze:3,meaning:3,spelling:3});assert.equal(new Set(questions.map(q=>q.en)).size,12);assert.ok(questions.every(q=>words.some(w=>w.en===q.en)));assert.notEqual(questions[0].mode,questions[1].mode);
});
test('cloze masks whole targets including phrases and repeated occurrences, never substrings',()=>{
 const q={en:'figure out',zh:'弄清楚',mode:'cloze',context:'Can you figure out this problem? We need to FIGURE OUT the answer.'};assert.equal(clozePrompt(q),'Can you ______ this problem? We need to ______ the answer.');assert.equal(gradeQuizAnswer(q,' Figure  Out. '),true);assert.equal(gradeQuizAnswer(q,'figure'),false);assert.equal(clozePrompt({en:'cat',context:'The category is clear.'}),null);assert.equal(clozePrompt({en:"don't",context:"Please don't stop."}),'Please ______ stop.');
});
test('without eligible sentences, cloze is unavailable and mixed mode explicitly falls back to spelling',()=>{
 const noContext=words.map(w=>({...w,context:''}));assert.equal(createWordbookQuestions(noContext,{mode:'cloze'}).length,0);const mix=createWordbookQuestions(noContext,{mode:'mixed'});assert.ok(mix.every(q=>['meaning','spelling','listening'].includes(q.mode)));assert.equal(mix.some(q=>q.mode==='mixed'),false);
});
test('each question type is regraded on the server and mixed rounds survive canonical resume',()=>{
 const questions=createWordbookQuestions(words,{mode:'mixed',limit:12,random:()=>.6}),input={id:crypto.randomUUID(),answers:questions.map(q=>({...q,answer:q.mode==='meaning'?q.zh:q.en,correct:false}))};const graded=validateQuizAttempt(input);assert.ok(graded.answers.every(a=>a.correct));for(const q of questions)assert.equal(gradeQuizAnswer(q,'wrong answer'),false);
 const draft=sessionFromView({sessionId:input.id,sessionAccount:'A',questions,at:4,answers:[],input:'partial',feedback:null},null,createSessionClock(),{mode:'mixed',scope:'due',limit:12}),validated=validateSession(draft,{requireQuestions:true});assert.equal(validated.settings.mode,'mixed');assert.deepEqual(viewFromSession(validated,'A').questions.map(q=>q.mode),questions.map(q=>q.mode));
});
