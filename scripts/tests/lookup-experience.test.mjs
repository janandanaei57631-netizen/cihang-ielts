import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lookupDictionary,lookupReadingWord,prefetchHighFrequency,suggestReadingWords} from '../../public/reader-lookup.js';
import {loadLookupStudy,studySections,prefetchLookupStudy} from '../../public/lookup-study.js';
import {collectReadingWords,filterReadingWords,createWordbookSearch} from '../../public/reader-wordbook.js';
const fixture=async url=>{try{return new Response(await readFile(new URL('../../public'+url,import.meta.url)));}catch{return new Response('',{status:404});}};
test('high-frequency prefetch answers hot queries without another dictionary request',async()=>{
 let requests=0;await prefetchHighFrequency({fetchImpl:async url=>{requests++;return fixture(url);}});const core=JSON.parse(await readFile(new URL('../../public/dictionary-core.json',import.meta.url),'utf8')),word=Object.keys(core)[0];const before=requests;for(let i=0;i<100;i++)assert.ok((await lookupDictionary(word,{fetchImpl:()=>{throw Error('unexpected network');}})).zh);assert.equal(requests,before);assert.equal(Object.keys(core).length,512);
});
test('second lookups retain their exact entries after more than eight other shards are used',async()=>{
 let requests=0;const fetchImpl=async url=>{requests++;return fixture(url);};const first=await lookupDictionary('serendipity',{fetchImpl});for(const word of ['abacus','beautician','cabbage','daffodil','earache','fabricate','galaxy','habitat','icicle','javelin'])await lookupDictionary(word,{fetchImpl});const before=requests;assert.deepEqual(await lookupDictionary('serendipity',{fetchImpl}),first);assert.equal(requests,before);
});
test('missing lookup offers safe spelling suggestions and an actionable fallback, never a false definition',async()=>{
 const dictionary=new Map([['receive',{zh:'接收'}],['recipe',{zh:'食谱'}],['recite',{zh:'背诵'}]]);const result=await lookupReadingWord('recieve',{dictionary,fetchImpl:async url=>url.startsWith('/dictionary/')?Response.json({}):Response.json({error:'弱网，请重试'},{status:503})});assert.equal(result.missing,true);assert.equal(result.zh,'');assert.match(result.notice,/重试/);assert.equal(result.suggestions[0].en,'receive');
 const controller=new AbortController();controller.abort();await assert.rejects(suggestReadingWords('recieve',{dictionary,signal:controller.signal}),{name:'AbortError'});
});
test('study layers retain original examples and exact curated morpheme membership',async()=>{
 const study=await loadLookupStudy('international',{fetchImpl:fixture});assert.ok(study.morphemes.some(m=>m.form==='inter-'));const other=await loadLookupStudy('interesting',{fetchImpl:fixture});assert.equal(other.morphemes.some(m=>m.form==='inter-'),false);const source=JSON.parse(await readFile(new URL('../../public/data/details-00.json',import.meta.url),'utf8')).V00002;const abandon=await loadLookupStudy('abandon',{fetchImpl:fixture});assert.equal(abandon.examples[0].en,source['英文例句']);assert.equal(abandon.examples[0].source,source['例句来源']);const html=studySections(null,{escape:s=>s,speakButton:s=>s});assert.match(html,/例句/);assert.match(html,/搭配/);assert.match(html,/未收录/);
});
test('background study prefetch respects data saver and limits network concurrency',async()=>{
 let calls=0,inFlight=0,max=0;const fetchImpl=async()=>{calls++;inFlight++;max=Math.max(max,inFlight);await new Promise(r=>setTimeout(r,1));inFlight--;return Response.json({});};const words=['xylophone','yak','zebra','quartz','violet','walrus'];await prefetchLookupStudy(words,{fetchImpl,connection:{saveData:true}});assert.equal(calls,0);await prefetchLookupStudy(words,{fetchImpl});assert.ok(calls>0);assert.ok(max<=2);
});
test('a thousand-word book indexes text and sources once and filters without changing favorites',()=>{
 const docs=Array.from({length:1000},(_,i)=>({id:'doc-'+i,title:'来源 '+i,sourceType:i%2?'video':'document',updatedAt:'2026-10-29',entries:[{en:'word '+i,zh:'自定义释义 '+i}]})),snapshot=JSON.stringify(docs),words=collectReadingWords(docs),index=createWordbookSearch(words);assert.equal(words.length,1000);assert.equal(createWordbookSearch(words),index);for(let i=0;i<100;i++){assert.equal(filterReadingWords(words,'自定义释义 999')[0].en,'word 999');assert.equal(filterReadingWords(words,'','@video').length,500);}assert.equal(JSON.stringify(docs),snapshot);
});
