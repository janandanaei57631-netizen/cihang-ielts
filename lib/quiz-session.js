import {validateSession,mergeSessions,sessionActivity} from '../public/quiz-session.js';
const columns='session_id,draft_json,questions_key,questions_hash,revision,activity_time,status,updated_at';
const keyFor=(user,id)=>'reader-quiz-drafts/'+encodeURIComponent(user)+'/'+id+'/questions.json';
/** @param {any} db @param {any} bucket @param {string} userId @param {string|null} [sessionId] @param {{knownRevision?:number|null}} [options] */
export async function readQuizSession(db,bucket,userId,sessionId=null,{knownRevision=null}={}){
 const row=sessionId?await db.prepare('SELECT '+columns+' FROM wordbook_quiz_drafts WHERE user_id=? AND session_id=?').bind(userId,sessionId).first():await db.prepare('SELECT '+columns+' FROM wordbook_quiz_drafts WHERE user_id=? AND status<>? ORDER BY activity_time DESC,updated_at DESC,session_id DESC LIMIT 1').bind(userId,'completed').first();
 if(!row)return {draft:null,revision:0};
 if(sessionId&&knownRevision===row.revision)return {draft:null,revision:row.revision,unchanged:true};
 const file=await bucket.get(row.questions_key);if(!file)throw Error('测验题目暂未读取，请重试；账号进度仍保留');
 const questions=await file.json();return {draft:{...JSON.parse(row.draft_json),questions,questionHash:row.questions_hash},revision:row.revision};
}
export async function listQuizSessions(db,userId){const result=await db.prepare('SELECT session_id,activity_time,status,revision,json_extract(draft_json,\'$.questionCount\') AS total,(SELECT count(*) FROM json_each(draft_json,\'$.answers\')) AS answered FROM wordbook_quiz_drafts WHERE user_id=? AND status<>? ORDER BY activity_time DESC LIMIT 20').bind(userId,'completed').all();return result.results??[];}
export async function saveQuizSession(db,bucket,userId,value){
 const incoming=validateSession(value,{acceptSnapshots:false}),now=Date.now(),timestamp=new Date(now).toISOString();
 const incomingQuestions=incoming.questions;let questionHash=incoming.questionHash;
 if(incomingQuestions)questionHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(incomingQuestions)))),b=>b.toString(16).padStart(2,'0')).join('');
 for(let retry=0;retry<8;retry++){
  const row=await db.prepare('SELECT '+columns+' FROM wordbook_quiz_drafts WHERE user_id=? AND session_id=?').bind(userId,incoming.sessionId).first();
  if(row&&(incoming.questionCount!==JSON.parse(row.draft_json).questionCount||questionHash&&questionHash!==row.questions_hash))throw Object.assign(Error('这套测验的题目版本不一致，请重新读取云端测验'),{status:409});
  if(!row&&!incomingQuestions)throw Object.assign(Error('这套测验尚未上传题目，请重试同步'),{status:428});
  const base=row?JSON.parse(row.draft_json):null,merged=mergeSessions(base,{...incoming,questions:undefined,questionHash:row?.questions_hash??questionHash});
  delete merged.questions;if(merged.finish&&!merged.finish.submitted)merged.finish.completedAt??=merged.finish.stamp.time;if(merged.finish&&!merged.finish.submitted)merged.finish.submitted=Object.fromEntries(Object.entries(merged.answers).map(([key,record])=>[key,record.value]));const raw=JSON.stringify(merged);if(new TextEncoder().encode(raw).length>1950000)throw Error('草稿内容过大，请先同步或结束本轮');
  const questionsKey=row?.questions_key??keyFor(userId,incoming.sessionId),status=merged.closed?'completed':merged.finish?'finished':'active',activity=sessionActivity(merged);
  if(!row){
   // Immutable question files: a second device can never replace this session's questions.
   const stored=await bucket.put(questionsKey,JSON.stringify(incomingQuestions),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json; charset=utf-8'}});
   if(!stored){const existing=await bucket.get(questionsKey);if(!existing)continue;const previous=await existing.json();if(JSON.stringify(previous)!==JSON.stringify(incomingQuestions))throw Object.assign(Error('测验题目已在其他设备建立，请重新读取'),{status:409});}
   const created=await db.prepare('INSERT OR IGNORE INTO wordbook_quiz_drafts(user_id,session_id,draft_json,questions_key,questions_hash,revision,activity_time,status,updated_at) VALUES(?,?,?,?,?,1,?,?,?) RETURNING revision').bind(userId,incoming.sessionId,raw,questionsKey,questionHash,activity,status,timestamp).first();
   if(created)return {draft:merged,revision:created.revision};
  }else{
   if(raw===row.draft_json)return {draft:merged,revision:row.revision};
   const updated=await db.prepare('UPDATE wordbook_quiz_drafts SET draft_json=?,revision=revision+1,activity_time=?,status=?,updated_at=? WHERE user_id=? AND session_id=? AND revision=? RETURNING revision').bind(raw,activity,status,timestamp,userId,incoming.sessionId,row.revision).first();
   if(updated)return {draft:merged,revision:updated.revision};
  }
 }
 throw Object.assign(Error('另一台设备正在同步，请稍后重试；本机答案仍保留'),{status:409});
}

export async function canonicalQuizAttempt(db,bucket,userId,input){
 const saved=await readQuizSession(db,bucket,userId,input.id);if(!saved.draft){if(input.requireCloudDraft)throw Error('请先同步本轮测验草稿，再保存成绩；本机答案仍保留');return input;}
 if(!saved.draft.finish?.submitted)throw Error('请先同步本轮测验进度，再保存成绩；答案仍保留');
 const submitted=saved.draft.finish.submitted,answers=saved.draft.questions.flatMap((question,i)=>Object.hasOwn(submitted,String(i))?[{en:question.en,zh:question.zh,mode:question.mode,...(question.target?{target:question.target}:{}),answer:submitted[i]}]:[]);
 return {...input,answers,...((saved.draft.finish?.completedAt??saved.draft.finish?.stamp?.time)>946684800000?{completedAt:new Date(saved.draft.finish.completedAt??saved.draft.finish.stamp.time).toISOString()}:{})};
}
export async function closeQuizSession(db,bucket,userId,id){const saved=await readQuizSession(db,bucket,userId,id);if(!saved.draft||saved.draft.closed)return;const draft=saved.draft;draft.closed={stamp:{time:Date.now(),seq:1,device:'server',id:crypto.randomUUID()}};await saveQuizSession(db,bucket,userId,draft);}
