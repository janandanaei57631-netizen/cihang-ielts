import { applyOperation, dayKey } from './engine.js';
export class CloudSync {
 constructor(onState,onStatus){this.onState=onState;this.onStatus=onStatus;this.pending=[];this.revision=-1;this.sending=false;this.closed=false;}
 async start(){
  const r=await fetch('/api/identity',{cache:'no-store'});if(!r.ok)throw Error('请联网并登录 ChatGPT 账号');this.user=await r.json();
  await this.pull();
  this.poll=setInterval(()=>{if(document.visibilityState==='visible'&&!this.sending){if(this.pending.length)this.retry();else this.pull().catch(()=>{if(!this.closed)this.status('离线 · 等待连接');});}},30000);
  window.addEventListener('online',()=>this.flush());
  window.addEventListener('beforeunload',e=>{if(this.pending.length){e.preventDefault();e.returnValue='';}});
  return this.user;
 }
 status(text){this.onStatus(text,this.pending.length);}
 push(event){if(!this.user||this.closed)throw Error('请重新登录学习账号');this.pending.push({...event,id:event.id??crypto.randomUUID(),day:event.day??dayKey()});this.status('正在同步');clearTimeout(this.debounce);this.debounce=setTimeout(()=>this.flush(),350);}
 acceptSnapshot(body,etag){
  if(!Number.isSafeInteger(body.revision)||body.revision<0)throw Error('云端记录版本无效，请重新同步');
  // Reads and uploads can finish out of order. Never replace a newer snapshot.
  if(body.revision<this.revision)return false;
  this.revision=body.revision;this.etag=etag;
  this.confirmedState=structuredClone(body.state);
  return true;
 }
 publishState(){
  // Keep the confirmed snapshot separate from optimistic edits in the page.
  const next=structuredClone(this.confirmedState);
  for(const e of this.pending)applyOperation(next,e);
  this.onState(next);
 }
 async pull(){
  const requestedRevision=this.revision;
  const r=await fetch('/api/state',{cache:'no-store',headers:this.etag?{'If-None-Match':this.etag}:{}});
  if(r.status===304){if(this.revision!==requestedRevision)return null;if(!this.pending.length){this.lastError=null;this.status('已同步到云端');}else this.status(this.lastError?'未同步 · 请联网重试':'正在同步');return null;}
  if(!r.ok)throw Error('云端记录暂时无法读取');
  const body=await r.json();if(body.accountKey!==this.user.userId){this.closed=true;this.status('账号已改变 · 请重新登录');throw Error('登录账号已改变，请重新打开 App');}
  const changed=body.revision!==this.revision;
  if(!this.acceptSnapshot(body,r.headers.get('etag')))return null;
  if(changed)this.publishState();
  this.lastError=null;this.status(this.pending.length?'正在同步':'已同步到云端');return body;
 }
 async flush(){
  if(this.closed)return;
  if(this.sending)return this.inFlight;
  if(!this.pending.length){this.lastError=null;if(this.user){try{return await this.pull();}catch(e){this.lastError=e;if(!this.closed)this.status('暂未连接云端');}}return;}
  this.sending=true;this.lastError=null;this.status('正在同步');
  this.inFlight=(async()=>{try{
   const batch=this.pending.slice(0,25),r=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountKey:this.user.userId,events:batch})});
   const body=await r.json();if(!r.ok)throw Error(body.error??'同步失败');if(body.accountKey!==this.user.userId){this.closed=true;throw Error('登录账号已改变，请重新打开 App');}
   this.acceptSnapshot(body,r.headers.get('etag'));const acknowledged=new Set(body.acknowledged);this.pending=this.pending.filter(e=>!acknowledged.has(e.id));
   this.publishState();this.status(this.pending.length?'正在同步':body.snapshotWarning?'学习记录已同步 · 恢复版本暂未建立':'已同步到云端');
  }catch(e){this.status(this.closed?'账号已改变 · 请重新登录':'未同步 · 请联网重试');this.lastError=e;}finally{this.sending=false;this.inFlight=null;if(this.pending.length&&!this.lastError)setTimeout(()=>this.flush(),50);}})();
  return this.inFlight;
 }
 async retry(){this.lastError=null;await this.flush();while(this.pending.length&&!this.lastError&&!this.closed)await this.flush();}
}
