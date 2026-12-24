import {gradeQuizAnswer,normalizeQuizAnswer} from './wordbook-quiz.js';
export function createQuizDraftStore({getAccountKey,storage}){
 const key=()=>{const account=getAccountKey?.();return account?'cihang-wordbook-quiz-v1:'+encodeURIComponent(account):null;};
 function read(){try{const name=key();if(!name||!storage)return null;const text=storage.getItem(name);if(!text||text.length>1000000)return null;const data=JSON.parse(text),q=data?.quiz;if(data.version!==1||!q||!Array.isArray(q.questions)||!q.questions.length||q.questions.length>200||!Array.isArray(q.answers)||q.answers.length>q.questions.length||!Number.isInteger(q.at)||q.at<0||q.at>q.questions.length||typeof q.sessionId!=='string')return null;
  for(const question of q.questions)if(!question||!['meaning','spelling','listening','cloze','usage'].includes(question.mode)||typeof question.en!=='string'||question.en.length>120||typeof question.zh!=='string'||question.zh.length>1500||!Array.isArray(question.options)||question.options.length>4||question.options.some(v=>typeof v!=='string'||v.length>1500))return null;
  q.answers=q.answers.map((answer,i)=>{const question=q.questions[i];if(normalizeQuizAnswer(answer.en)!==normalizeQuizAnswer(question.en)||typeof answer.answer!=='string'||answer.answer.length>1500)throw Error('invalid answer');return {...question,answer:answer.answer,correct:gradeQuizAnswer(question,answer.answer)};});
  q.feedback=q.feedback?q.answers[q.at]??null:null;q.input=String(q.input??'').slice(0,120);
  if(q.attempt){if(!/^[a-f0-9-]{36}$/i.test(q.attempt.id)||!q.answers.length) return null;q.attempt={id:q.attempt.id,answers:q.answers.map(({en,zh,mode,answer,target})=>({en,zh,mode,answer,...(target?{target}:{})}))};q.saveState='error';q.saveError='上次结果尚未确认同步，请重试保存。';}
  else if(q.at>=q.questions.length)return null;
  return data;
 }catch{return null;}}
 return {read,save(data){const name=key();if(!name||!storage)return null;try{const text=JSON.stringify({version:1,...data});if(text.length>1000000)return false;storage.setItem(name,text);return true;}catch{return false;}},clear(sessionId){try{const name=key();if(!name||!storage)return;const current=read();if(current?.quiz.sessionId===sessionId)storage.removeItem(name);}catch{}}};
}
