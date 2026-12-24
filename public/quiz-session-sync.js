import {createSessionClock,mergeSessions,sessionFromView,viewFromSession,sessionActivity,importLegacyDraft,validateSession} from './quiz-session.js';
export function createQuizSessionSync({getAccountKey,storage,legacyStore,request,ownerWindow,onChange=()=>{},onStatus=()=>{},beforeApply=()=>{},now=Date.now,intervalMs=10000}){
 let account=null,generation=0,activeId=null,offset=0,started=false,loading=false,inFlight=null,poll=null,uploadTimer=null,clock=createSessionClock(undefined,()=>now()+offset),status='local',localError=false;
 let remoteSessions=[];const drafts=new Map(),dirty=new Map(),revisions=new Map();let mutation=0;
 const timers=ownerWindow??globalThis;
 const prefix=()=> 'cihang-quiz-session-v2:'+encodeURIComponent(account??'')+':';
 const activeKey=()=> 'cihang-quiz-session-active-v2:'+encodeURIComponent(account??'');
 const setStatus=(kind,message)=>{status=kind;onStatus({kind,message,dirty:dirty.size,localError,loading});};
 const online=()=>ownerWindow?.navigator?.onLine!==false;
 const view=()=>drafts.get(activeId)??null;
 function write(id){if(!storage||!account)return;try{storage.setItem(prefix()+id,JSON.stringify({draft:drafts.get(id),revision:revisions.get(id)??0,dirty:dirty.has(id)}));storage.setItem(activeKey(),activeId??'');localError=false;}catch{localError=true;setStatus('local-error','设备暂存空间不足，请保持页面打开并连接网络完成同步');}}
 function mergeOne(draft,{revision=0,changed=false}={}){
  if(!draft)return null;const prior=drafts.get(draft.sessionId),merged=mergeSessions(prior,draft);clock.observe(merged);drafts.set(draft.sessionId,merged);revisions.set(draft.sessionId,Math.max(revisions.get(draft.sessionId)??0,revision));if(changed)dirty.set(draft.sessionId,++mutation);return merged;
 }
 function readDisk(){
  if(!storage||!account)return;
  try{
   const names=[];for(let i=0;i<storage.length;i++){const name=storage.key(i);if(name?.startsWith(prefix()))names.push(name);}
   for(const name of names){try{const record=JSON.parse(storage.getItem(name)),draft=validateSession(record.draft,{requireQuestions:true,now:now()+offset});mergeOne(draft,{revision:record.revision,changed:record.dirty===true});}catch{/* Never delete an unreadable legacy/local record. */}}
   const selected=storage.getItem(activeKey());if(!activeId&&drafts.has(selected)&&!drafts.get(selected).closed)activeId=selected;
  }catch{localError=true;}
 }
 function choose(){if(activeId&&drafts.has(activeId)&&!drafts.get(activeId).closed)return;activeId=[...drafts.values()].filter(d=>!d.closed).sort((a,b)=>sessionActivity(b)-sessionActivity(a)||b.sessionId.localeCompare(a.sessionId))[0]?.sessionId??null;}
 function restore(){
  const next=getAccountKey?.()??null;if(next===account&&started)return view();
  generation++;account=next;started=true;activeId=null;drafts.clear();dirty.clear();revisions.clear();remoteSessions=[];offset=0;clock=createSessionClock(undefined,()=>now()+offset);readDisk();
  const legacy=legacyStore?.read();if(legacy){try{const draft=importLegacyDraft(legacy,account);if(draft&&!drafts.has(draft.sessionId))mergeOne(draft,{changed:true});}catch{}}
  choose();return view();
 }
 function updateView(quiz,settings){
  restore();if(!quiz||quiz.sessionAccount!==account)return null;
  const existing=drafts.get(quiz.sessionId),next=sessionFromView(quiz,existing,clock,settings);
  if(JSON.stringify(existing)===JSON.stringify(next)){if(existing?.closed&&dirty.has(next.sessionId))schedule();return next;}
  mergeOne(next,{changed:true});activeId=next.sessionId;write(activeId);setStatus(online()?'pending':'offline',online()?'草稿已暂存，正在同步到账号…':'离线 · 答案已暂存本机，联网后自动合并');schedule();return next;
 }
 function schedule(){timers.clearTimeout(uploadTimer);if(!account||!dirty.size||!online())return;uploadTimer=timers.setTimeout(()=>{flush().catch(()=>{});},350);}
 function sameAccount(key,token){return key===getAccountKey?.()&&token===generation;}
 async function flush(){
  restore();if(!account||!dirty.size||!online())return view();if(inFlight)return inFlight;
  const key=account,token=generation;setStatus('syncing','正在合并账号草稿…');
  const task=(async()=>{
   let count=0;
   while(dirty.size&&sameAccount(key,token)&&online()&&count++<30){
    const id=dirty.keys().next().value,snapshot=structuredClone(drafts.get(id)),sentMutation=dirty.get(id),body={...snapshot};
    if((revisions.get(id)??0)>0)delete body.questions;
    let result;
    try{result=await request('/api/reader/quiz/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountKey:key,draft:body})});}
    catch(error){if(error.status===428&&body.questions===undefined){revisions.set(id,0);continue;}throw error;}
    if(!sameAccount(key,token))return null;if(result.accountKey!==key)throw Error('登录账号已改变，本机草稿仍保留');
    if(result.serverTime)offset=result.serverTime-now();beforeApply();
    const previous=JSON.stringify(view());mergeOne(result.draft,{revision:result.revision});
    if(dirty.get(id)===sentMutation)dirty.delete(id);write(id);
    if(JSON.stringify(view())!==previous)onChange(view(),{remote:true});
   }
   if(sameAccount(key,token))setStatus(dirty.size?'pending':'synced',dirty.size?'草稿仍有更新，正在继续同步…':'草稿已同步到账号 · 换设备可继续');
   return view();
  })().catch(error=>{if(sameAccount(key,token))setStatus('offline',error.message+'；答案仍保留，联网后会重试');return view();}).finally(()=>{if(inFlight===task)inFlight=null;});
  inFlight=task;return task;
 }
 async function pull({initial=false,sessionId=null}={}){
  restore();if(!account)return view();const key=account,token=generation,before=now();loading=initial;setStatus('loading',initial?'正在检查账号中的未完成测验…':'正在检查另一台设备的进度…');
  try{
   const id=sessionId??(!initial?activeId:null),result=await request('/api/reader/quiz/draft'+(id?'?session='+encodeURIComponent(id)+((revisions.get(id)??0)>0?'&revision='+revisions.get(id):''):''));
   if(!sameAccount(key,token))return null;if(result.accountKey!==key)throw Error('登录账号已改变');
   if(Array.isArray(result.sessions))remoteSessions=result.sessions;
   if(result.serverTime)offset=result.serverTime-(before+now())/2;beforeApply();const previous=JSON.stringify(view());
   if(result.draft){mergeOne(validateSession(result.draft,{requireQuestions:true,now:now()+offset}),{revision:result.revision});write(result.draft.sessionId);if(initial&&(!view()||sessionActivity(result.draft)>sessionActivity(view())))activeId=result.draft.sessionId;}
   if(sessionId&&drafts.has(sessionId))activeId=sessionId;
   loading=false;if(JSON.stringify(view())!==previous)onChange(view(),{remote:true});
   setStatus(dirty.size?'pending':'synced',dirty.size?'正在上传并合并本机作答…':'草稿已同步到账号 · 换设备可继续');
   await flush();return view();
  }catch(error){if(sameAccount(key,token)){loading=false;setStatus('offline','云端暂未连接 · 本机作答会保留，联网后自动重试');}return view();}
 }
 function startPolling(){if(poll)return;poll=timers.setInterval(()=>{if(ownerWindow?.document?.visibilityState==='hidden')return;flush().then(()=>pull()).catch(()=>{});},intervalMs);}
 function pause(){timers.clearInterval(poll);poll=null;timers.clearTimeout(uploadTimer);if(dirty.size)flush().catch(()=>{});}
 ownerWindow?.addEventListener('online',()=>{flush().then(()=>pull({initial:!activeId})).catch(()=>{});});
 ownerWindow?.addEventListener('storage',event=>{if(!event.key?.startsWith(prefix()))return;const previous=JSON.stringify(view());beforeApply();readDisk();choose();if(previous!==JSON.stringify(view()))onChange(view(),{remote:true});schedule();});
 ownerWindow?.document?.addEventListener('visibilitychange',()=>{if(ownerWindow.document.visibilityState==='visible')flush().then(()=>pull()).catch(()=>{});});
 function available(){const result=new Map(remoteSessions.map(s=>[s.session_id,s]));for(const draft of drafts.values()){if(draft.closed){result.delete(draft.sessionId);continue;}result.set(draft.sessionId,{session_id:draft.sessionId,activity_time:sessionActivity(draft),total:draft.questionCount,answered:Object.keys(draft.answers).length,status:draft.finish?'finished':'active'});}return [...result.values()].sort((a,b)=>b.activity_time-a.activity_time);}
 return {restore,clearSelection(){activeId=null;try{storage?.setItem(activeKey(),'');}catch{}},getAvailable:available,async selectSession(id){beforeApply();if(drafts.has(id)){activeId=id;onChange(view(),{remote:true});write(id);}return pull({sessionId:id});},getCurrent:()=>view(),updateView,flush,pull,async load(){restore();startPolling();await pull({initial:true});return view();},pause,getStatus:()=>({kind:status,localError,loading,dirty:dirty.size}),getView:()=>viewFromSession(view(),account)};
}
