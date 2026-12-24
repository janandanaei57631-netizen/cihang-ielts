import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyQuizProgress,applyQuizAttempt,validateQuizAttempt,upgradeQuizProgress} from '../../lib/wordbook-quiz.js';
import {quizDailySummary,quizDay,quizAddDays,reviewState} from '../../public/quiz-review.js';
const attempt=(answer='wrong',en='cat')=>validateQuizAttempt({id:crypto.randomUUID(),answers:[{en,zh:'猫',mode:'spelling',answer}]});
test('wrong answers enter the wrong book and become due on the next Beijing day',()=>{
 const progress=applyQuizAttempt(emptyQuizProgress(),attempt(),'2026-10-29T15:59:00Z');assert.equal(progress.words.cat.reviewPending,true);assert.equal(progress.words.cat.due,'2026-10-30');assert.equal(quizDailySummary(progress,'2026-10-29').due,0);assert.equal(quizDailySummary(progress,'2026-10-30').due,1);
});
test('same-day correction cannot erase the scheduled review; later days close the loop',()=>{
 let p=applyQuizAttempt(emptyQuizProgress(),attempt(),'2026-10-29T01:00:00Z');p=applyQuizAttempt(p,attempt('CAT'),'2026-10-29T02:00:00Z');assert.equal(p.words.cat.lastCorrect,true);assert.equal(p.words.cat.reviewStage,0);assert.equal(p.words.cat.due,'2026-10-30');
 p=applyQuizAttempt(p,attempt('cat'),'2026-10-30T01:00:00Z');assert.equal(p.words.cat.reviewStage,1);assert.equal(p.words.cat.due,'2026-11-02');p=applyQuizAttempt(p,attempt('cat'),'2026-10-30T02:00:00Z');assert.equal(p.words.cat.reviewStage,1);
 p=applyQuizAttempt(p,attempt('cat'),'2026-11-02T01:00:00Z');assert.equal(p.words.cat.reviewPending,true);assert.equal(p.words.cat.due,'2026-11-09');p=applyQuizAttempt(p,attempt('cat'),'2026-11-09T01:00:00Z');assert.equal(p.words.cat.reviewPending,false);assert.equal(quizDailySummary(p,'2026-11-09').pending,0);
});
test('a failed spaced review resets the schedule without losing cumulative correct/wrong counts',()=>{
 let p=applyQuizAttempt(emptyQuizProgress(),attempt(),'2026-10-29T01:00:00Z');p=applyQuizAttempt(p,attempt('cat'),'2026-10-30T01:00:00Z');p=applyQuizAttempt(p,attempt(),'2026-11-02T01:00:00Z');assert.equal(p.words.cat.reviewStage,0);assert.equal(p.words.cat.due,'2026-11-03');assert.equal(p.words.cat.correct,1);assert.equal(p.words.cat.wrong,2);
});
test('daily totals, accuracy and check-ins equal server-graded answers, including Beijing midnight',()=>{
 const input=validateQuizAttempt({id:crypto.randomUUID(),answers:[{en:'cat',zh:'猫',mode:'spelling',answer:'CAT',correct:false},{en:'dog',zh:'狗',mode:'meaning',answer:'猫',correct:true},{en:'read',zh:'阅读',mode:'listening',answer:' read. '}]});
 const p=applyQuizAttempt(emptyQuizProgress(),input,'2026-10-29T16:00:00Z'),today=quizDailySummary(p,'2026-10-30');assert.equal(p.answered,3);assert.equal(p.correct,2);assert.equal(today.total,3);assert.equal(today.correct,2);assert.equal(today.accuracy,67);assert.equal(today.checkedIn,true);assert.equal(quizDailySummary(p,'2026-10-29').total,0);assert.equal(quizDay('2026-10-29T15:59:59Z'),'2026-10-29');
 assert.equal(applyQuizAttempt(p,input,'2026-10-31T01:00:00Z'),p,'retry must not change totals or the submission day');
});
test('attempt IDs remain idempotent after the old 500-attempt window rolls over',()=>{
 const first=attempt('cat');let p=applyQuizAttempt(emptyQuizProgress(),first);for(let i=0;i<505;i++)p=applyQuizAttempt(p,attempt('cat'));assert.equal(p.rounds,506);assert.equal(p.recentAttempts.includes(first.id),false);assert.equal(applyQuizAttempt(p,first),p);assert.equal(p.appliedAttempts.length,506);
});
test('legacy upgrades preserve totals, words and history without inventing missing daily records',()=>{
 const old={rounds:42,answered:500,correct:400,words:{cat:{en:'cat',wrong:2,correct:1,lastCorrect:false,lastAt:'2026-10-28T01:00:00Z'}},recentAttempts:['known'],history:[{id:'known',at:'2026-10-28T01:00:00Z',total:3,correct:2}],extra:'keep'};const original=structuredClone(old),upgraded=upgradeQuizProgress(old);assert.deepEqual(old,original);assert.equal(upgraded.answered,500);assert.equal(upgraded.correct,400);assert.deepEqual(upgraded.words,old.words);assert.equal(upgraded.days['2026-10-28'].total,3);assert.equal(upgraded.legacyDailyLimited,true);assert.equal(reviewState(upgraded.words.cat).due,'2026-10-29');assert.deepEqual(upgradeQuizProgress(upgraded),upgraded);
});
test('streaks use submitted practice days and allow yesterday while today has not been studied',()=>{
 let p=emptyQuizProgress();for(const day of ['2026-10-27','2026-10-28','2026-10-29'])p=applyQuizAttempt(p,attempt('cat'),day+'T01:00:00Z');assert.equal(quizDailySummary(p,'2026-10-30').streak,3);assert.equal(quizDailySummary(p,'2026-10-31').streak,0);assert.equal(quizAddDays('2026-10-31',1),'2026-11-01');
});

test('an early review counts as practice but cannot skip the next due date',()=>{
 let p=applyQuizAttempt(emptyQuizProgress(),attempt(),'2026-10-29T01:00:00Z');p=applyQuizAttempt(p,attempt('cat'),'2026-10-30T01:00:00Z');p=applyQuizAttempt(p,attempt('cat'),'2026-10-31T01:00:00Z');assert.equal(p.words.cat.reviewStage,1);assert.equal(p.words.cat.reviewPending,true);assert.equal(p.words.cat.due,'2026-11-02');assert.equal(quizDailySummary(p,'2026-10-31').total,1);
});
