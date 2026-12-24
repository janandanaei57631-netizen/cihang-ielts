import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudSync } from '../public/cloud.js';
import { freshState, applyOperation, validateOperation } from '../public/engine.js';
import { COURSE_KEYS } from '../public/curriculum-key.js';
import { guidedRoute } from '../public/guided-learning.js';
const make=()=>{const statuses=[];let updates=0;const c=new CloudSync(()=>updates++,s=>statuses.push(s));c.user={userId:'user-A'};return {c,statuses,updates:()=>updates};};
test('Manual synchronization drains all batches before returning',async t=>{
 t.mock.method(globalThis,'setTimeout',()=>0);let server=freshState(),revision=0,uploads=0;
 t.mock.method(globalThis,'fetch',async(_url,options)=>{assert.equal(options.method,'POST');const {events}=JSON.parse(options.body);uploads++;events.forEach(e=>applyOperation(server,e));return Response.json({accountKey:'user-A',revision:++revision,state:server,acknowledged:events.map(e=>e.id)});});
 const {c}=make();c.pending=Array.from({length:51},()=>({id:crypto.randomUUID(),day:'2026-10-10',type:'time',seconds:1}));await c.retry();assert.equal(c.pending.length,0);assert.equal(uploads,3);assert.equal(server.days['2026-10-10'].seconds,51);
});
test('Offline manual sync reports failure instead of successful reading',async t=>{t.mock.method(globalThis,'fetch',async()=>{throw Error('offline');});const {c,statuses,updates}=make();await c.retry();assert.equal(c.lastError.message,'offline');assert.equal(updates(),0);assert.equal(statuses.at(-1),'暂未连接云端');});
test('Lost upload keeps the original operations for retry',async t=>{t.mock.method(globalThis,'fetch',async()=>{throw Error('connection lost');});const {c,updates}=make();const operation={id:crypto.randomUUID(),type:'time',seconds:10,day:'2026-10-08'};c.pending.push(operation);await c.retry();assert.equal(c.pending.length,1);assert.equal(c.pending[0].id,operation.id);assert.equal(updates(),0);assert.equal(c.lastError.message,'connection lost');});
test('A changed account cannot replace the current account state',async t=>{t.mock.method(globalThis,'fetch',async()=>Response.json({accountKey:'user-B',state:freshState(),revision:1}));const {c,updates}=make();await assert.rejects(c.pull(),/账号已改变/);assert.equal(c.closed,true);assert.equal(updates(),0);});
test('Unchanged polling reads no repeated account payload',async t=>{let calls=0;const tag='"user-A:2"';t.mock.method(globalThis,'fetch',async(_url,options)=>{calls++;if(calls===1)return Response.json({accountKey:'user-A',state:freshState(),revision:2},{headers:{ETag:tag}});assert.equal(options.headers['If-None-Match'],tag);return new Response(null,{status:304,headers:{ETag:tag}});});const {c,updates}=make();await c.pull();await c.pull();assert.equal(updates(),1);assert.equal(c.lastError,null);});

const coursePass=skill=>validateOperation({id:crypto.randomUUID(),day:'2026-10-10',type:'courseTest',unitId:'a1-1',skill,answers:Object.fromEntries(COURSE_KEYS['a1-1'][skill].map(q=>[q.id,q.answer])),assisted:false});
const routeBank={levels:[{units:[{id:'a1-1'}]}]};
test('A delayed old read cannot send a passed lesson back to the same step',async t=>{
 let resolveRead,shown=freshState();
 const oldRead=new Promise(resolve=>{resolveRead=resolve;});
 const pass=coursePass('vocabulary'),saved=applyOperation(freshState(),pass);
 const c=new CloudSync(s=>{shown=s;},()=>{});c.user={userId:'user-A'};
 t.mock.method(globalThis,'fetch',async(_url,options)=>options?.method==='POST'?Response.json({accountKey:'user-A',state:saved,revision:2,acknowledged:[pass.id]},{headers:{ETag:'"user-A:2"'}}):oldRead);
 const reading=c.pull();applyOperation(shown,pass);c.pending.push(pass);await c.flush();
 assert.equal(guidedRoute(shown,routeBank).next.id,'grammar');
 resolveRead(Response.json({accountKey:'user-A',state:freshState(),revision:1},{headers:{ETag:'"user-A:1"'}}));await reading;
 assert.equal(c.revision,2);assert.equal(c.etag,'"user-A:2"');assert.equal(c.pending.length,0);
 assert.equal(guidedRoute(shown,routeBank).next.id,'grammar');
});
test('A delayed upload response preserves newer progress from another device',async t=>{
 let resolveUpload,shown=freshState();const upload=new Promise(resolve=>{resolveUpload=resolve;});
 const pass=coursePass('vocabulary'),saved=applyOperation(freshState(),pass),newer=structuredClone(saved);
 applyOperation(newer,coursePass('grammar'));
 const c=new CloudSync(s=>{shown=s;},()=>{});c.user={userId:'user-A'};c.pending.push(pass);
 t.mock.method(globalThis,'fetch',async(_url,options)=>options?.method==='POST'?upload:Response.json({accountKey:'user-A',state:newer,revision:3},{headers:{ETag:'"user-A:3"'}}));
 const sending=c.flush();await c.pull();
 resolveUpload(Response.json({accountKey:'user-A',state:saved,revision:2,acknowledged:[pass.id]},{headers:{ETag:'"user-A:2"'}}));await sending;
 assert.equal(c.revision,3);assert.equal(c.etag,'"user-A:3"');assert.equal(c.pending.length,0);
 assert.equal(guidedRoute(shown,routeBank).next.id,'listening');
});
test('Acknowledging an older upload removes optimistic time without losing the newer snapshot',async t=>{
 let resolveUpload,shown;const upload=new Promise(resolve=>{resolveUpload=resolve;});
 const time={id:crypto.randomUUID(),type:'time',seconds:10,day:'2026-10-10'},saved=applyOperation(freshState(),time),newer=structuredClone(saved);
 newer.notes.V00001='Note from another device';
 const c=new CloudSync(s=>{shown=s;},()=>{});c.user={userId:'user-A'};c.pending.push(time);
 t.mock.method(globalThis,'fetch',async(_url,options)=>options?.method==='POST'?upload:Response.json({accountKey:'user-A',state:newer,revision:3}));
 const sending=c.flush();await c.pull();
 resolveUpload(Response.json({accountKey:'user-A',state:saved,revision:2,acknowledged:[time.id]}));await sending;
 assert.equal(c.revision,3);assert.equal(shown.days['2026-10-10'].seconds,10);assert.equal(shown.notes.V00001,'Note from another device');
});
