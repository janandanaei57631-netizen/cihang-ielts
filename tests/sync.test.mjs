import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { freshState,rateWord,dayLog,validateOperation,applyOperation,dayKey,addDays } from '../public/engine.js';
import { readState,commitOperations,stateTag,matchesStateTag } from '../lib/sync-server.js';
class D1 {
 constructor(){this.sqlite=new DatabaseSync(':memory:');for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort())this.sqlite.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));}
 prepare(sql){const db=this;return {bind(...args){for(const arg of args)if(typeof arg==='string'&&Buffer.byteLength(arg)>2_000_000)throw Error('D1 row capacity exceeded');return {run:async()=>({meta:{changes:Number(db.sqlite.prepare(sql).run(...args).changes)}}),first:async()=>db.sqlite.prepare(sql).get(...args),all:async()=>({results:db.sqlite.prepare(sql).all(...args)}),sql,args};}};}
 async batch(statements){this.sqlite.exec('BEGIN');try{const r=statements.map(s=>({meta:{changes:Number(this.sqlite.prepare(s.sql).run(...s.args).changes)}}));this.sqlite.exec('COMMIT');return r;}catch(e){this.sqlite.exec('ROLLBACK');throw e;}}
}
const event=(type,fields={})=>validateOperation({id:crypto.randomUUID(),type,day:'2026-10-08',...fields});
test('Same-day consolidation does not advance the spacing twice',()=>{const s=freshState();rateWord(s,'V00001',2,'new','2026-10-08');rateWord(s,'V00001',2,'review','2026-10-08');assert.equal(s.words.V00001.stage,0);assert.equal(s.words.V00001.due,'2026-10-09');rateWord(s,'V00001',2,'review','2026-10-09');assert.equal(s.words.V00001.due,'2026-10-12');});
test('Simultaneous devices merge progress and deduplicate retries',async()=>{const db=new D1(),a=event('rate',{wordId:'V00001',rating:2,mode:'new'}),b=event('rate',{wordId:'V00002',rating:1,mode:'new'});await Promise.all([commitOperations(db,'user-A',[a],freshState,applyOperation),commitOperations(db,'user-A',[b],freshState,applyOperation)]);const x=await readState(db,'user-A',freshState);assert.deepEqual(Object.keys(x.state.words).sort(),['V00001','V00002']);assert.equal(dayLog(x.state,'2026-10-08').new.length,2);await commitOperations(db,'user-A',[a],freshState,applyOperation);const after=await readState(db,'user-A',freshState);assert.equal(after.revision,x.revision);assert.equal(after.state.words.V00001.reps,1);});
test('Two devices studying the same new word count it once',async()=>{const db=new D1();await Promise.all([1,2].map(()=>commitOperations(db,'user-A',[event('rate',{wordId:'V00001',rating:2,mode:'new'})],freshState,applyOperation)));const {state}=await readState(db,'user-A',freshState);assert.equal(dayLog(state,'2026-10-08').new.length,1);assert.equal(dayLog(state,'2026-10-08').review.length,0);assert.equal(state.words.V00001.stage,0);});
test('Accounts are isolated and each field is preserved',async()=>{const db=new D1();await commitOperations(db,'user-A',[event('note',{wordId:'V00001',text:'A private note'}),event('time',{seconds:125}),event('config',{config:{newTarget:120}})],freshState,applyOperation);await commitOperations(db,'user-A',[event('config',{config:{rate:.7}})],freshState,applyOperation);const a=await readState(db,'user-A',freshState),b=await readState(db,'user-B',freshState);assert.equal(a.state.config.newTarget,120);assert.equal(a.state.config.rate,.7);assert.equal(a.state.notes.V00001,'A private note');assert.equal(dayLog(a.state,'2026-10-08').seconds,125);assert.deepEqual(b.state.notes,{});assert.deepEqual(b.state.words,{});});
test('Invalid records and false writing completions are rejected',()=>{assert.throws(()=>event('rate',{wordId:'V99999',rating:3,mode:'new'}));assert.throws(()=>event('output',{text:'too short',complete:true}));assert.throws(()=>event('time',{seconds:999}));assert.throws(()=>event('config',{config:{newTarget:0}}));});
test('Learning days use the same Beijing date across devices',()=>{assert.equal(dayKey(new Date('2026-10-07T16:00:00Z')),'2026-10-08');assert.equal(addDays('2026-12-31',1),'2027-01-01');});

test('Whole-library progress and Unicode notes exceed one row safely',async()=>{const db=new D1(),large=freshState();for(let i=1;i<=12000;i++){const id='V'+String(i).padStart(5,'0');rateWord(large,id,2,'new',addDays('2026-10-08',Math.floor((i-1)/100)));large.notes[id]='词义和使用方法'.repeat(12);}large.notes.V12000='🎧'.repeat(2000)+'study';assert.ok(Buffer.byteLength(JSON.stringify(large))>2_000_000);await commitOperations(db,'large-user',[event('import',{state:large})],freshState,applyOperation);const {state}=await readState(db,'large-user',freshState);assert.equal(Object.keys(state.words).length,12000);assert.equal(state.notes.V12000,large.notes.V12000);assert.equal(state.notes.V01000,large.notes.V01000);const rows=db.sqlite.prepare('SELECT length(CAST(chunk_json AS BLOB)) AS bytes FROM learner_state_chunks').all();assert.ok(rows.length>1);assert.ok(rows.every(r=>r.bytes<2_000_000));});

test('Proxy-weakened ETags skip unchanged downloads without matching a different account or revision',()=>{
 const expected=stateTag('user-A',1);
 assert.equal(matchesStateTag('W/'+expected,expected),true);
 assert.equal(matchesStateTag(' "other:0", W/'+expected+' ',expected),true);
 assert.equal(matchesStateTag('*',expected),true);
 assert.equal(matchesStateTag('W/'+stateTag('user-A',0),expected),false);
 assert.equal(matchesStateTag('W/'+stateTag('user-B',1),expected),false);
 assert.equal(matchesStateTag(null,expected),false);
});
