import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {authorizeDesktop,exchangeDesktop,readDesktopUser,revokeDesktop,digest,validateHandoff,cookieToken,grantCookie} from '../lib/desktop-login.js';
class D1 {
 constructor(){this.sqlite=new DatabaseSync(':memory:');for(const f of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())this.sqlite.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));}
 prepare(sql){const sqlite=this.sqlite;return {bind(...args){return {sql,args,first:async()=>sqlite.prepare(sql).get(...args),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}})};}};}
 async batch(statements){this.sqlite.exec('BEGIN');try{const result=statements.map(s=>({meta:{changes:Number(this.sqlite.prepare(s.sql).run(...s.args).changes)}}));this.sqlite.exec('COMMIT');return result;}catch(e){this.sqlite.exec('ROLLBACK');throw e;}}
}
const random=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
const user={userId:'site-user-A',email:'learner@example.invalid',displayName:'Learner',fullName:null};
async function attempt(){const input={id:random(),state:random(),verifier:random(),token:random()};return {input,handoff:{id:input.id,state:input.state,challenge:await digest(input.verifier)}};}
test('Browser approval and proof exchange grant only the platform account, with no secret in the callback',async()=>{
 const db=new D1(),{input,handoff}=await attempt();
 assert.equal((await exchangeDesktop(db,input,100)).status,202);
 await assert.rejects(authorizeDesktop(db,handoff,null,100));
 const {callback}=await authorizeDesktop(db,handoff,user,100);
 assert.equal(new URL(callback).protocol,'cihang-ielts:');assert.equal(callback.includes(input.token),false);assert.equal(callback.includes(input.verifier),false);
 assert.equal((await exchangeDesktop(db,input,101)).status,200);
 assert.deepEqual(await readDesktopUser(db,input.token,102),user);
 assert.equal(await readDesktopUser(db,random(),102),null);
 const rows=db.sqlite.prepare('SELECT token_hash,user_json FROM desktop_grants').all();assert.equal(rows.length,1);assert.notEqual(rows[0].token_hash,input.token);
});
test('Wrong device proof, wrong callback state and overwritten approvals are rejected',async()=>{
 const db=new D1(),{input,handoff}=await attempt();await authorizeDesktop(db,handoff,user,100);
 assert.equal((await exchangeDesktop(db,{...input,verifier:random()},101)).status,403);
 assert.equal((await exchangeDesktop(db,{...input,state:random()},101)).status,403);
 await assert.rejects(authorizeDesktop(db,handoff,{...user,userId:'site-user-B'},101));
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM desktop_grants').get().n,0);
 assert.equal((await exchangeDesktop(db,input,102)).status,200);assert.equal((await readDesktopUser(db,input.token,103)).userId,user.userId);
});
test('A lost response can be retried by the same device, while a different token cannot reuse the request',async()=>{
 const db=new D1(),{input,handoff}=await attempt();await authorizeDesktop(db,handoff,user,100);
 const first=await exchangeDesktop(db,input,101),again=await exchangeDesktop(db,input,102);
 assert.equal(again.status,200);assert.equal(first.expiresAt,again.expiresAt);
 assert.equal((await exchangeDesktop(db,{...input,token:random()},103)).status,410);
 assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM desktop_grants').get().n,1);
});
test('Concurrent redemptions issue a single grant and cannot change its account',async()=>{
 const db=new D1(),{input,handoff}=await attempt();await authorizeDesktop(db,handoff,user,100);
 const results=await Promise.all([exchangeDesktop(db,input,101),exchangeDesktop(db,{...input,token:random()},101)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,410]);assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM desktop_grants').get().n,1);
});
test('Expired handoffs, expired grants and revoked credentials fail closed',async()=>{
 const db=new D1(),{input,handoff}=await attempt();await authorizeDesktop(db,handoff,user,100);
 assert.equal((await exchangeDesktop(db,input,100+600000)).status,410);
 const b=await attempt();await authorizeDesktop(db,b.handoff,user,700000);const grant=await exchangeDesktop(db,b.input,700001);
 assert.equal(await readDesktopUser(db,b.input.token,grant.expiresAt),null);
 assert.deepEqual(await readDesktopUser(db,b.input.token,700002),user);
 await revokeDesktop(db,b.input.token);assert.equal(await readDesktopUser(db,b.input.token,700003),null);
});
test('Callback parameters are bounded and native grant cookies are protected from script and cross-site requests',()=>{
 assert.throws(()=>validateHandoff({id:'https://evil.test',state:random(),challenge:random()}));
 const token=random();assert.equal(cookieToken('__Host-cihang-desktop='+token),token);
 assert.equal(cookieToken('__Host-cihang-desktop='+token+'; __Host-cihang-desktop='+token),null);
 assert.match(grantCookie(token),/HttpOnly; SameSite=Strict; Secure$/);assert.equal(grantCookie(token).includes('Domain='),false);
});
