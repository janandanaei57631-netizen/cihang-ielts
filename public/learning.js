import {ensureCurriculum,validateCurriculumEvent,applyCurriculumEvent,restoreCurriculum,mergeCurriculum,courseProgress} from './curriculum-engine.js';
import { WORD_KEYS } from './word-key.js';
import { TRAINING_KEYS } from './training-key.js';
export const norm=s=>String(s??'').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}\s']/gu,' ').replace(/\s+/g,' ').trim();
export const nextDay=(day,n)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export function ensureLearning(s){s.config={adaptive:true,testType:'academic',...s.config};for(const k of ['attempts','mistakes','trainingMistakes','writing','speaking','exams','practiceDrafts'])if(!s[k]||typeof s[k]!=='object'||Array.isArray(s[k]))s[k]={};ensureCurriculum(s);return s;}
export function validateLearningEvent(raw,e){
 if(raw.type==='exam'){
  if(typeof raw.sessionId!=='string'||!/^[0-9a-f-]{36}$/i.test(raw.sessionId)||!['reading','listening'].includes(raw.skill)||typeof raw.startedAt!=='string'||!Number.isFinite(Date.parse(raw.startedAt))||!raw.answers||typeof raw.answers!=='object'||Array.isArray(raw.answers))throw Error('测试草稿无效');
  const allowed=new Set(Object.values(TRAINING_KEYS).filter(t=>t.skill===raw.skill).flatMap(t=>t.questions.map(q=>q.id)));e.answers={};for(const [id,answer] of Object.entries(raw.answers)){if(!allowed.has(id)||typeof answer!=='string'||answer.length>1000)throw Error('测试答案无效');e.answers[id]=answer;}Object.assign(e,{sessionId:raw.sessionId,skill:raw.skill,startedAt:raw.startedAt,completed:!!raw.completed});
 }else if(raw.type==='practiceDraft'){
  const key=TRAINING_KEYS[raw.taskId];if(!key||!raw.answers||typeof raw.answers!=='object'||Array.isArray(raw.answers))throw Error('练习草稿无效');e.taskId=raw.taskId;e.answers={};for(const [id,answer] of Object.entries(raw.answers)){if(!key.questions.some(q=>q.id===id)||typeof answer!=='string'||answer.length>1000)throw Error('练习答案无效');e.answers[id]=answer;}
 }else if(raw.type==='quiz'){
  if(!Object.hasOwn(WORD_KEYS,raw.wordId)||!['spelling','meaning','cloze','listen'].includes(raw.kind)||typeof raw.answer!=='string'||raw.answer.length>500)throw Error('测验答案无效');
  Object.assign(e,{wordId:raw.wordId,kind:raw.kind,answer:raw.answer,diagnostic:!!raw.diagnostic});e.correct=raw.kind==='meaning'?raw.answer===raw.wordId:norm(raw.answer)===norm(WORD_KEYS[raw.wordId]);
 }else if(raw.type==='training'){
  const key=TRAINING_KEYS[raw.taskId];if(!key||!Array.isArray(raw.answers)||raw.answers.length!==key.questions.length)throw Error('练习题目无效');
  const byId=new Map(raw.answers.map(a=>[a?.questionId,a?.answer]));if(byId.size!==key.questions.length)throw Error('答题记录重复或不完整');
  e.taskId=raw.taskId;e.skill=key.skill;e.seconds=Math.max(0,Math.min(14400,Number(raw.seconds)||0));e.timed=!!raw.timed;e.assisted=!!raw.assisted;
  e.answers=key.questions.map(q=>{const answer=byId.get(q.id);if(typeof answer!=='string'||answer.length>1000)throw Error('练习答案无效');const withinLimit=!q.maxWords||answer.trim().split(/\s+/).filter(Boolean).length<=q.maxWords;return {questionId:q.id,answer,correct:withinLimit&&[q.answer,...(q.acceptedAnswers??[])].some(a=>norm(a)===norm(answer)),expected:q.answer};});e.correct=e.answers.filter(a=>a.correct).length;e.total=e.answers.length;
 }else if(raw.type==='writing'){
  if(typeof raw.text!=='string'||raw.text.length>20000||!['paragraph','task1','task2','letter'].includes(raw.kind))throw Error('写作记录无效');
  const min=raw.kind==='task2'?250:raw.kind==='paragraph'?80:150;const count=raw.text.match(/\b[A-Za-z]+(?:['’-][A-Za-z]+)*\b/g)?.length??0;
  if(raw.complete&&count<min)throw Error('完成该写作任务至少需要 '+min+' 个英文单词');
  if(raw.draftId&&!(typeof raw.draftId==='string'&&/^[0-9a-f-]{36}$/i.test(raw.draftId)))throw Error('写作版本编号无效');
  Object.assign(e,{draftId:raw.draftId??e.id,text:raw.text,kind:raw.kind,taskId:typeof raw.taskId==='string'?raw.taskId.slice(0,80):'',complete:!!raw.complete,rewriteOf:typeof raw.rewriteOf==='string'?raw.rewriteOf.slice(0,80):''});
 }else if(raw.type==='speaking'){
  if(typeof raw.clipId!=='string'||!/^[0-9a-f-]{36}$/i.test(raw.clipId)||!Number.isFinite(raw.seconds)||raw.seconds<=0||raw.seconds>300)throw Error('口语录音记录无效');
  Object.assign(e,{clipId:raw.clipId,seconds:raw.seconds,taskId:String(raw.taskId??'').slice(0,80),transcript:String(raw.transcript??'').slice(0,10000)});
 }else if(raw.type==='restore'){
  if(!Number.isInteger(raw.baseRevision)||raw.baseRevision<0||!raw.state)throw Error('恢复版本无效');e.baseRevision=raw.baseRevision;e.state=raw.state;
 }else if(!validateCurriculumEvent(raw,e))return false;
 return true;
}
function trimRecords(obj,max){const keys=Object.keys(obj);if(keys.length>max)keys.sort((a,b)=>(obj[a].day??'').localeCompare(obj[b].day??'')).slice(0,keys.length-max).forEach(k=>delete obj[k]);}
function updateMistake(map,id,correct,e,extra={}){
 const old=map[id];if(!correct){map[id]={...old,...extra,count:(old?.count??0)+1,lastWrong:e.day,due:nextDay(e.day,1),streak:0,lastCorrect:'',resolved:false};return;}
 if(!old||old.resolved)return;
 if(e.day>old.lastWrong&&e.day!==old.lastCorrect){old.streak++;old.lastCorrect=e.day;old.due=nextDay(e.day,old.streak===1?3:7);if(old.streak>=2)old.resolved=true;}
}
export function applyLearningEvent(s,e){
 ensureLearning(s);
 if(e.type==='exam'){s.exams[e.sessionId]={sessionId:e.sessionId,day:e.day,skill:e.skill,startedAt:e.startedAt,answers:e.answers,completed:e.completed};trimRecords(s.exams,50);}
 else if(e.type==='practiceDraft'){s.practiceDrafts[e.taskId]={day:e.day,answers:e.answers};}
 else if(e.type==='quiz'){
  if(s.attempts[e.id])return true;
  const prior=Object.values(s.attempts).filter(a=>a.type==='quiz'&&a.wordId===e.wordId&&!a.diagnostic).sort((a,b)=>a.day.localeCompare(b.day))[0];
  s.attempts[e.id]={type:'quiz',day:e.day,wordId:e.wordId,kind:e.kind,answer:e.answer,correct:e.correct,diagnostic:e.diagnostic,firstDay:prior?.firstDay??prior?.day??e.day};
  if(!e.diagnostic)updateMistake(s.mistakes,e.wordId,e.correct,e,{kind:e.kind,answer:e.answer});
 }else if(e.type==='training'){
  if(s.attempts[e.id])return true;delete s.practiceDrafts[e.taskId];s.attempts[e.id]={type:'training',day:e.day,taskId:e.taskId,skill:e.skill,correct:e.correct,total:e.total,answers:e.answers,seconds:e.seconds,timed:e.timed,assisted:e.assisted};
  for(const a of e.answers)updateMistake(s.trainingMistakes,e.taskId+':'+a.questionId,a.correct,e,{taskId:e.taskId,questionId:a.questionId,answer:a.answer,expected:a.expected,skill:e.skill});
 }else if(e.type==='writing'){s.writing[e.draftId??e.id]={day:e.day,text:e.text,kind:e.kind,taskId:e.taskId,complete:e.complete,rewriteOf:e.rewriteOf};trimRecords(s.writing,100);}
 else if(e.type==='speaking'){s.speaking[e.clipId]={day:e.day,seconds:e.seconds,taskId:e.taskId,transcript:e.transcript};trimRecords(s.speaking,200);}
 else if(!applyCurriculumEvent(s,e))return false;
 trimRecords(s.attempts,6000);return true;
}
export function restoreLearningBackup(out,input){
 ensureLearning(out);for(const k of ['attempts','writing','speaking','exams','practiceDrafts'])for(const [id,v] of Object.entries(input[k]??{})){if((k!=='practiceDrafts'&&!/^[0-9a-f-]{36}$/i.test(id))||!v||!/^\d{4}-\d{2}-\d{2}$/.test(v.day))continue;try{let event;if(k==='attempts'&&v.type==='quiz'){event={id,type:'quiz',day:v.day,...v};}else if(k==='attempts'&&v.type==='training'){event={id,type:'training',day:v.day,...v};}else if(k==='writing'){event={id,type:'writing',day:v.day,...v};}else if(k==='speaking'){event={id,type:'speaking',day:v.day,clipId:id,...v};}else if(k==='exams'){event={id,type:'exam',day:v.day,...v};}else if(k==='practiceDrafts'){event={id:crypto.randomUUID(),type:'practiceDraft',taskId:id,day:v.day,...v};}if(event){const cleaned={id,type:event.type,day:event.day};if(validateLearningEvent(event,cleaned))applyLearningEvent(out,cleaned);}}catch{}}
 return restoreCurriculum(out,input);
}
export function mergeLearning(target,source){ensureLearning(target);ensureLearning(source);for(const k of ['attempts','writing','speaking']){const prior={...target[k]};Object.assign(target[k],source[k],prior);}for(const [id,m] of Object.entries(source.mistakes))if(!target.mistakes[id]||m.lastWrong>target.mistakes[id].lastWrong)target.mistakes[id]=m;for(const [id,m] of Object.entries(source.trainingMistakes))if(!target.trainingMistakes[id]||m.lastWrong>target.trainingMistakes[id].lastWrong)target.trainingMistakes[id]=m;return mergeCurriculum(target,source);}
export function weekReport(s,day){ensureLearning(s);const from=nextDay(day,-6),attempts=Object.values(s.attempts).filter(a=>a.day>=from&&a.day<=day),quiz=attempts.filter(a=>a.type==='quiz'&&!a.diagnostic),tests=attempts.filter(a=>a.type==='training'&&!a.assisted);
 const percent=a=>a.length?Math.round(a.filter(x=>x.correct).length/a.length*100):null;
 const first=new Map();for(const a of quiz)if(!first.has(a.wordId)||a.day<first.get(a.wordId).day)first.set(a.wordId,a);
 const retention=n=>quiz.filter(a=>a.firstDay&&Math.round((new Date(a.day)-new Date(a.firstDay))/86400000)>=n);
 const one=retention(1),seven=retention(7),skillSummary={};for(const skill of ['listening','reading']){const rows=tests.filter(a=>a.skill===skill);const total=rows.reduce((n,a)=>n+a.total,0),correct=rows.reduce((n,a)=>n+a.correct,0);skillSummary[skill]={total,correct,accuracy:total?Math.round(correct/total*100):null};}
 const days=Object.entries(s.days).filter(([d])=>d>=from&&d<=day),minutes=Math.floor(days.reduce((n,[,d])=>n+d.seconds,0)/60);
 const weakest=Object.entries(skillSummary).filter(([,v])=>v.total>0).sort((a,b)=>a[1].accuracy-b[1].accuracy)[0]?.[0]??null;
 return {from,to:day,quizCount:quiz.length,quizAccuracy:percent(quiz),firstAccuracy:percent([...first.values()]),firstSample:first.size,retention1:percent(one),retention1Sample:one.length,retention7:percent(seven),retention7Sample:seven.length,skills:skillSummary,minutes,activeDays:days.filter(([,d])=>d.seconds>0||d.new.length||d.review.length).length,unresolved:Object.values(s.mistakes).filter(m=>!m.resolved).length,writing:Object.values(s.writing).filter(w=>w.day>=from&&w.day<=day&&w.complete).length,speaking:Object.values(s.speaking).filter(w=>w.day>=from&&w.day<=day).length,weakest};
}
export function planFor(s,day){ensureLearning(s);const r=weekReport(s,day),base=s.config.newTarget,backlog=Object.values(s.words).filter(w=>w.due<=day).length,reasons=[];let target=base;
 if(s.config.adaptive){const initial=Object.values(s.attempts).filter(a=>a.diagnostic&&a.day>=nextDay(day,-6)).slice(-20);if(r.quizCount<10&&initial.length>=20&&initial.filter(a=>a.correct).length/initial.length<.6){target=Math.max(20,Math.round(base*.6/10)*10);reasons.push('初测提示需打牢基础，先降低新词量');}if(r.quizCount>=10&&r.quizAccuracy<65){target=Math.max(20,Math.round(base*.6/10)*10);reasons.push('近 7 天测验正确率低于 65%，先减少新词');}else if(r.quizCount>=10&&r.quizAccuracy<80){target=Math.max(20,Math.round(base*.8/10)*10);reasons.push('近 7 天测验正确率低于 80%，增加巩固');}if(backlog>s.config.reviewTarget){target=Math.min(target,Math.max(20,Math.round(base*.5/10)*10));reasons.push('到期复习积压，优先消化旧词');}}
 const daysLeft=s.config.examDate?Math.ceil((new Date(s.config.examDate+'T00:00:00Z')-new Date(day+'T00:00:00Z'))/86400000):null;
 const band=Number.parseFloat(s.config.targetBand);let times=[30,50,40,45,35,40];if(s.config.adaptive&&band>=7&&band<=9&&!(daysLeft!==null&&daysLeft>=0&&daysLeft<=14)){times=[30,40,40,45,40,45];reasons.push('目标分数为 7 或以上，增加口语和写作表达时间；这不预测提分');}if(s.config.adaptive&&daysLeft!==null&&daysLeft>=0&&daysLeft<=14){times=[40,20,45,50,35,50];target=Math.min(target,40);reasons.push('距离考试不超过 14 天，增加限时训练与纠错');}else if(s.config.adaptive&&r.weakest){const weak=r.skills[r.weakest];if(weak.total>=8&&weak.accuracy<65){times[1]-=10;times[r.weakest==='listening'?2:3]+=10;reasons.push('最近 '+(r.weakest==='listening'?'听力':'阅读')+' 正确率偏低，增加 10 分钟专项');}}
 const factor=s.config.minutes/240,scaled=times.map(t=>Math.floor(t*factor));scaled[5]+=s.config.minutes-scaled.reduce((a,b)=>a+b,0);
 const titles=['到期复习与错题',s.config.learningTrack==='ielts'?'新词与主动回忆':'新词回忆与单元语法','整段听力与听写','阅读定位与题型','口语录音与回听','写作纠错与重写'];const actions=['review','new','listening','reading','speaking','writing'];
 const course=courseProgress(s);if(s.config.learningTrack!=='ielts')reasons.push('分级课程路线：'+course.unlockedLevel+'；新词时段留出 10 分钟学习语法，听说读写推进已解锁单元');
 return {courseLevel:course.unlockedLevel,newTarget:target,reviewTarget:s.config.reviewTarget,minutes:s.config.minutes,daysLeft,reasons:reasons.length?reasons:['按你设置的学习量推进；积累至少 10 次测验后再按结果调整'],blocks:titles.map((title,i)=>({title,minutes:scaled[i],action:actions[i],description:i===0?'优先到期词，错题在不同日期重测':i===1?target+' 个新词目标，分组学习':i===2?'完整音频练习、核对答案与原文':i===3?'限时答题，标出原文依据':i===4?'录音 → 回听 → 自查并重录':'检查具体错误，保存修改前后版本'})),report:r};
}