import {gradeQuizAnswer,normalizeQuizAnswer} from './wordbook-quiz.js';
export const SESSION_VERSION=2;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const modes=new Set(['meaning','spelling','listening','cloze','usage']);
export function compareStamp(a,b){if(!a)return b?-1:0;if(!b)return 1;return a.time-b.time||a.seq-b.seq||a.device.localeCompare(b.device)||a.id.localeCompare(b.id);}
const latest=(a,b)=>compareStamp(a?.stamp,b?.stamp)>=0?a:b;
const stampOK=s=>s&&Number.isSafeInteger(s.time)&&s.time>=0&&Number.isSafeInteger(s.seq)&&s.seq>=0&&typeof s.device==='string'&&s.device.length<=80&&typeof s.id==='string'&&s.id.length<=80;
export function createSessionClock(device=crypto.randomUUID(),now=Date.now){let last=0,seq=0;return {stamp(){last=Math.max(Math.round(now()),last);return {time:last,seq:++seq,device,id:crypto.randomUUID()};},observe(draft){for(const record of [...Object.values(draft?.answers??{}),...Object.values(draft?.inputs??{}),draft?.cursor,draft?.finish,draft?.closed])if(record?.stamp){last=Math.max(last,Math.min(record.stamp.time,Math.round(now())+300000));seq=Math.max(seq,record.stamp.seq);}}};}
export function normalizeQuestions(questions){return questions.map((q,i)=>({id:String(i),key:normalizeQuizAnswer(q.en),en:q.en,zh:q.zh,mode:q.mode,options:q.options??[],context:String(q.context??'').slice(0,1500),...(q.target?{target:q.target,clue:String(q.clue??'').slice(0,1500),translation:String(q.translation??'').slice(0,1500),scene:String(q.scene??'').slice(0,120)}:{})}));}
export function validateSession(value,{requireQuestions=false,acceptSnapshots=true,now=Date.now()}={}){
 if(!value||value.version!==2||!uuid.test(value.sessionId??'')||!Number.isInteger(value.questionCount)||value.questionCount<1||value.questionCount>200)throw Error('测验草稿格式无效');
 const result={version:2,sessionId:value.sessionId,startedAt:Number.isSafeInteger(value.startedAt)?value.startedAt:0,questionCount:value.questionCount,settings:{mode:modes.has(value.settings?.mode)||value.settings?.mode==='mixed'?value.settings.mode:'spelling',scope:['all','filtered','wrong','due'].includes(value.settings?.scope)?value.settings.scope:'all',limit:Math.min(200,Math.max(1,Number(value.settings?.limit)||10))},answers:{},inputs:{},cursor:null,finish:null,closed:null};
 if(value.questions!==undefined){
  if(!Array.isArray(value.questions)||value.questions.length!==value.questionCount)throw Error('测验题目不完整');
  result.questions=normalizeQuestions(value.questions);
  const seen=new Set();
  for(const q of result.questions){if(!modes.has(q.mode)||typeof q.en!=='string'||!/^[A-Za-z][A-Za-z’' -]{0,119}$/.test(q.en)||typeof q.zh!=='string'||!q.zh.trim()||q.zh.length>1500||!Array.isArray(q.options)||q.options.length>4||q.options.some(s=>typeof s!=='string'||s.length>1500)||seen.has(q.key))throw Error('测验题目格式无效');if(q.target&&(typeof q.target!=='string'||! /^[A-Za-z][A-Za-z’' -]{0,119}$/.test(q.target)||!q.context||!q.context.toLowerCase().includes(q.target.toLowerCase())))throw Error('测验短语格式无效');if(q.mode==='usage'&&(!q.target||q.options.length<2||!q.options.includes(q.target)))throw Error('搭配题格式无效');seen.add(q.key);}
 }else if(requireQuestions)throw Error('首次同步需要完整测验题目');
 function checkedStamp(s){if(!stampOK(s)||s.time>now+300000)throw Error('测验时间无效，请校准设备时间后重试');return {...s};}
 for(const field of ['answers','inputs']){
  if(!value[field]||typeof value[field]!=='object'||Array.isArray(value[field])||Object.keys(value[field]).length>value.questionCount)throw Error('测验答案格式无效');
  for(const [key,record] of Object.entries(value[field])){if(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.questionCount||typeof record?.value!=='string'||record.value.length>(field==='inputs'?120:1500))throw Error('测验答案格式无效');result[field][key]={value:record.value,stamp:checkedStamp(record.stamp)};}
 }
 if(value.cursor){const c=value.cursor;if(!Number.isInteger(c.at)||c.at<0||c.at>=value.questionCount||!['question','feedback','result'].includes(c.phase))throw Error('测验位置无效');result.cursor={at:c.at,phase:c.phase,stamp:checkedStamp(c.stamp)};}
 for(const field of ['finish','closed'])if(value[field])result[field]={stamp:checkedStamp(value[field].stamp)};
 if(acceptSnapshots&&Number.isSafeInteger(value.finish?.completedAt)&&value.finish.completedAt<=now+300000&&result.finish)result.finish.completedAt=value.finish.completedAt;
 if(acceptSnapshots&&value.finish?.submitted){const submitted={};for(const [key,answer] of Object.entries(value.finish.submitted)){if(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.questionCount||typeof answer!=='string'||answer.length>1500)throw Error('提交快照无效');submitted[key]=answer;}result.finish.submitted=submitted;}
 if(typeof value.questionHash==='string'&&/^[a-f0-9]{64}$/.test(value.questionHash))result.questionHash=value.questionHash;
 return result;
}
export function mergeSessions(a,b){
 if(!a)return structuredClone(b);if(!b)return structuredClone(a);
 if(a.sessionId!==b.sessionId||a.questionCount!==b.questionCount)throw Error('不能把不同测验合并成同一套题');
 if(a.questionHash&&b.questionHash&&a.questionHash!==b.questionHash)throw Error('同一测验的题目版本不一致');
 if(a.questions&&b.questions&&JSON.stringify(normalizeQuestions(a.questions))!==JSON.stringify(normalizeQuestions(b.questions)))throw Error('同一测验的题目不能被替换');
 const result={...a,...b,questions:a.questions??b.questions,settings:a.settings??b.settings,startedAt:Math.min(a.startedAt??0,b.startedAt??0),answers:{},inputs:{},cursor:latest(a.cursor,b.cursor),finish:latest(a.finish,b.finish),closed:latest(a.closed,b.closed)};
 if(result.finish&&(a.finish?.completedAt||b.finish?.completedAt))result.finish.completedAt=a.finish?.completedAt??b.finish.completedAt;
 if(result.finish&&(a.finish?.submitted||b.finish?.submitted))result.finish.submitted=structuredClone(a.finish?.submitted??b.finish.submitted);
 for(const field of ['answers','inputs'])for(const key of new Set([...Object.keys(a[field]??{}),...Object.keys(b[field]??{})]))result[field][key]=latest(a[field]?.[key],b[field]?.[key]);
 return structuredClone(result);
}
export function sessionActivity(draft){return Math.max(draft?.startedAt??0,...[...Object.values(draft?.answers??{}),...Object.values(draft?.inputs??{}),draft?.cursor,draft?.finish].map(v=>v?.stamp?.time??0));}
export function sessionFromView(quiz,previous,clock,settings){
 const questions=normalizeQuestions(quiz.questions),initial=!previous;
 let draft=previous?structuredClone(previous):{version:2,sessionId:quiz.sessionId,questionCount:questions.length,questions,startedAt:Date.now(),settings,answers:{},inputs:{},cursor:null,finish:null,closed:null};
 if(draft.sessionId!==quiz.sessionId)throw Error('测验已切换');
 for(const answer of previous?.finish&&quiz.attempt?[]:quiz.answers??[]){const at=questions.findIndex(q=>q.key===normalizeQuizAnswer(answer.en));if(at<0)continue;if(!draft.answers[at]||draft.answers[at].value!==answer.answer)draft.answers[at]={value:answer.answer,stamp:clock.stamp()};}
 const at=Math.min(questions.length-1,Math.max(0,quiz.at)),phase=quiz.attempt?'result':quiz.feedback?'feedback':'question';
 if(phase==='question'&&(draft.inputs[at]?.value??'')!==(quiz.input??''))draft.inputs[at]={value:quiz.input??'',stamp:clock.stamp()};
 if(initial||draft.cursor?.at!==at||draft.cursor?.phase!==phase)draft.cursor={at,phase,stamp:clock.stamp()};
 if(initial)draft.startedAt=draft.cursor.stamp.time;
 if(quiz.attempt&&!draft.finish)draft.finish={stamp:clock.stamp()};
 if(quiz.saveState==='saved'&&!draft.closed)draft.closed={stamp:clock.stamp()};
 return draft;
}
export function viewFromSession(draft,accountKey){
 if(!draft?.questions)return null;
 const questions=normalizeQuestions(draft.questions),allAnswers=questions.flatMap((q,i)=>draft.answers[i]?[{...q,answer:draft.answers[i].value,correct:gradeQuizAnswer(q,draft.answers[i].value)}]:[]);
 const submitted=draft.finish?.submitted,answers=submitted?questions.flatMap((q,i)=>Object.hasOwn(submitted,String(i))?[{...q,answer:submitted[i],correct:gradeQuizAnswer(q,submitted[i])}]:[]):allAnswers;
 const lateAnswers=submitted?allAnswers.filter(a=>submitted[questions.findIndex(q=>q.key===a.key)]!==a.answer):[];
 let at=Math.min(questions.length-1,draft.cursor?.at??0),phase=draft.cursor?.phase??'question';
 const feedback=phase==='feedback'&&draft.answers[at]?{...questions[at],answer:draft.answers[at].value,correct:gradeQuizAnswer(questions[at],draft.answers[at].value)}:null;
 const quiz={lateAnswers,sessionId:draft.sessionId,sessionAccount:accountKey,questions,at,answers,input:phase==='question'?draft.inputs[at]?.value??'':'',feedback,attempt:null,saveState:'',saveError:''};
 if(draft.finish||draft.closed||phase==='result'){
  quiz.attempt={id:draft.sessionId,answers:answers.map(({en,zh,mode,answer,target})=>({en,zh,mode,answer,...(target?{target}:{})}))};quiz.saveState=draft.closed?'saved':'error';quiz.saveError='本轮答案已保留，请保存成绩；重复保存不会重复计分。';
 }
 return quiz;
}
export function importLegacyDraft(saved,accountKey){
 const q=saved?.quiz;if(!q||!uuid.test(q.sessionId??'')||!q.questions?.length)return null;
 const clock=createSessionClock('legacy',()=>0),draft=sessionFromView(q,null,clock,saved.settings??{mode:'spelling',scope:'all',limit:10});draft.startedAt=0;
 for(const field of ['answers','inputs'])for(const record of Object.values(draft[field]))record.stamp.time=0;
 for(const field of ['cursor','finish','closed'])if(draft[field])draft[field].stamp.time=0;
 return validateSession(draft,{requireQuestions:true});
}
