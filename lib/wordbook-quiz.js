import {gradeQuizAnswer,normalizeQuizAnswer} from '../public/wordbook-quiz.js';
import {applyWordReview,quizDay} from '../public/quiz-review.js';

const storageKey=userId=>'reader-quiz/'+encodeURIComponent(userId)+'/progress.json';
export const emptyQuizProgress=()=>({rounds:0,answered:0,correct:0,words:{},recentAttempts:[],history:[],days:{},appliedAttempts:[],statsVersion:2});
export function upgradeQuizProgress(progress){
 const result=structuredClone(progress);if(result.statsVersion===2&&result.days&&Array.isArray(result.appliedAttempts))return result;
 result.days=result.days??{};const seen=new Set();
 for(const row of result.history??[]){if(seen.has(row.id))continue;seen.add(row.id);const day=quizDay(row.at),daily=result.days[day]??{total:0,correct:0,rounds:0};daily.total+=row.total;daily.correct+=row.correct;daily.rounds++;result.days[day]=daily;}
 result.appliedAttempts=[...new Set([...(result.appliedAttempts??[]),...(result.recentAttempts??[]),...seen])];result.statsVersion=2;result.legacyDailyLimited=(result.rounds??0)>seen.size;return result;
}
export function validateQuizAttempt(input){
 if(!/^[a-f0-9-]{36}$/i.test(input?.id??'')||!Array.isArray(input?.answers)||!input.answers.length||input.answers.length>200)throw Error('测验记录格式无效');
 const keys=new Set();
 const answers=input.answers.map(row=>{
  if(!['meaning','spelling','listening','cloze','usage'].includes(row?.mode)||typeof row.en!=='string'||!/^[A-Za-z][A-Za-z’' -]{0,119}$/.test(row.en)||typeof row.zh!=='string'||!row.zh.trim()||row.zh.length>1500||typeof row.answer!=='string'||row.answer.length>1500)throw Error('测验答案格式无效');
  const key=normalizeQuizAnswer(row.en);if(keys.has(key))throw Error('同一轮不能重复记录同一个词');keys.add(key);
  if(row.target!==undefined&&(typeof row.target!=='string'||! /^[A-Za-z][A-Za-z’' -]{0,119}$/.test(row.target)))throw Error('短语答案格式无效');if(row.mode==='usage'&&!row.target)throw Error('搭配答案格式无效');
  const answer={key,en:row.en.trim(),zh:row.zh.trim(),mode:row.mode,answer:row.answer,...(row.target?{target:row.target}:{})};
  return {...answer,correct:gradeQuizAnswer(answer,answer.answer)};
 });
 if(input.completedAt!==undefined&&(!Number.isFinite(Date.parse(input.completedAt))||Date.parse(input.completedAt)>Date.now()+300000||Date.parse(input.completedAt)<946684800000))throw Error('测验完成时间无效');
 return {id:input.id,answers,...(input.completedAt?{completedAt:input.completedAt}:{}),...(['device-completed','server-received'].includes(input.dateBasis)?{dateBasis:input.dateBasis}:{})};
}
export function applyQuizAttempt(progress,attempt,now=new Date().toISOString()){
 if((progress.appliedAttempts??progress.recentAttempts).includes(attempt.id))return progress;
 const result=upgradeQuizProgress(progress),completedAt=attempt.completedAt??now,day=quizDay(completedAt);result.detailEpoch??={at:now,baseline:{answered:result.answered,correct:result.correct,rounds:result.rounds}};result.verifiedDays??={};result.statsRevision=(result.statsRevision??0)+1;let reviewCompleted=0;
 result.rounds++;result.answered+=attempt.answers.length;result.correct+=attempt.answers.filter(a=>a.correct).length;
 for(const answer of attempt.answers){
  const previous=Object.hasOwn(result.words,answer.key)?result.words[answer.key]:null;const word=applyWordReview(previous,answer,completedAt);if(answer.correct&&word.reviewStage>(previous?.reviewStage??0)&&(!previous?.lastAt||Date.parse(completedAt)>=Date.parse(previous.lastAt)))reviewCompleted++;if(previous?.lastAt&&Date.parse(completedAt)<Date.parse(previous.lastAt)){result.words[answer.key]={...previous,correct:(previous.correct??0)+(answer.correct?1:0),wrong:(previous.wrong??0)+(answer.correct?0:1)};}else result.words[answer.key]=word;
 }
 const daily=result.days[day]??{total:0,correct:0,rounds:0};daily.total+=attempt.answers.length;daily.correct+=attempt.answers.filter(a=>a.correct).length;daily.rounds++;result.days[day]=daily;
 const verified=result.verifiedDays[day]??{total:0,correct:0,rounds:0,reviewCompleted:0};verified.total+=attempt.answers.length;verified.correct+=attempt.answers.filter(a=>a.correct).length;verified.rounds++;verified.reviewCompleted+=reviewCompleted;verified.serverReceivedDateCount=(verified.serverReceivedDateCount??0)+(attempt.dateBasis==='server-received'||!attempt.completedAt?attempt.answers.length:0);result.verifiedDays[day]=verified;
 result.appliedAttempts.push(attempt.id);
 result.recentAttempts=[...result.recentAttempts,attempt.id].slice(-500);
 result.history=[{id:attempt.id,at:completedAt,receivedAt:now,total:attempt.answers.length,correct:attempt.answers.filter(a=>a.correct).length},...result.history].slice(0,30);
 return result;
}
export async function readQuizProgress(bucket,userId){
 const file=await bucket.get(storageKey(userId));return file?upgradeQuizProgress(await file.json()):emptyQuizProgress();
}
async function writeDailyRecord(bucket,userId,day,progress){
 const row=progress.verifiedDays?.[day];if(!row)return;const key='reader-quiz/'+encodeURIComponent(userId)+'/days/'+day+'.json';
 for(let retry=0;retry<6;retry++){const file=await bucket.get(key),current=file?await file.json():null;if((current?.revision??-1)>(progress.statsRevision??0))return;const body={version:1,date:day,...row,revision:progress.statsRevision,detailEpoch:progress.detailEpoch.at};const saved=await bucket.put(key,JSON.stringify(body),{httpMetadata:{contentType:'application/json; charset=utf-8'},onlyIf:file?{etagMatches:file.etag}:{etagDoesNotMatch:'*'}});if(saved)return;}
 throw Error('每日明细尚未确认保存，请稍后重试；累计作答已保留且不会重复计数');
}
export async function saveQuizAttempt(bucket,userId,input){
 let attempt=validateQuizAttempt(input);const key=storageKey(userId),now=new Date().toISOString(),detailKey='reader-quiz/'+encodeURIComponent(userId)+'/attempts/'+attempt.id+'.json';
 for(let retry=0;retry<6;retry++){
  const file=await bucket.get(key),progress=file?await file.json():emptyQuizProgress();
  if((progress.appliedAttempts??progress.recentAttempts).includes(attempt.id)){const detail=await bucket.get(detailKey);if(detail)await writeDailyRecord(bucket,userId,quizDay((await detail.json()).completedAt),progress);return upgradeQuizProgress(progress);}
  const existing=await bucket.get(detailKey);if(existing)attempt=validateQuizAttempt(await existing.json());else{attempt={...attempt,dateBasis:attempt.completedAt?'device-completed':'server-received',completedAt:attempt.completedAt??now};const saved=await bucket.put(detailKey,JSON.stringify({...attempt,receivedAt:now}),{httpMetadata:{contentType:'application/json; charset=utf-8'},onlyIf:{etagDoesNotMatch:'*'}});if(!saved)continue;}
  const next=applyQuizAttempt(progress,attempt,now),saved=await bucket.put(key,JSON.stringify(next),{httpMetadata:{contentType:'application/json; charset=utf-8'},onlyIf:file?{etagMatches:file.etag}:{etagDoesNotMatch:'*'}});
  if(saved){await writeDailyRecord(bucket,userId,quizDay(attempt.completedAt),next);return next;}
 }
 throw Error('另一台设备刚更新了测验记录，请点击重试保存');
}
