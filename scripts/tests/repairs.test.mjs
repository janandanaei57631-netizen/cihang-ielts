import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {lookupDictionary,lookupReadingWord} from '../../public/reader-lookup.js';
import {onlineLookup,validChinese} from '../../lib/online-lookup.js';
import {fetchPronunciation} from '../../lib/pronunciation.js';
import {createDeviceSpeechPlayer} from '../../public/device-speech.js';
import {createCloudSpeechPlayer} from '../../public/cloud-speech.js';
import {createSpeechFallback} from '../../public/speech-fallback.js';
import {edgeConnectionURL,edgeMessages} from '../../lib/edge-tts.js';
import {createWordbookQuestions,gradeQuizAnswer} from '../../public/wordbook-quiz.js';
import {emptyQuizProgress,validateQuizAttempt,applyQuizAttempt,saveQuizAttempt,readQuizProgress} from '../../lib/wordbook-quiz.js';
import {readingWordEntries} from '../../public/reader-wordbook.js';

const fixtureFetch=async url=>new Response(await readFile(new URL('../../public'+url,import.meta.url)),{headers:{'Content-Type':'application/json'}});
test('extended dictionary resolves words, phrases, case and curly apostrophes without online translation',async()=>{
 let online=0;
 const fetchImpl=async(url,options)=>{if(url.startsWith('/api/')){online++;throw Error('translation offline');}return fixtureFetch(url,options);};
 for(const word of ['serendipity','meticulous','turn a blind eye','  FIGURE   OUT  ']){
  const result=await lookupReadingWord(word,{fetchImpl});assert.match(result.zh,/[\u3400-\u9fff]/u);
 }
 const phrase=await lookupDictionary('figure out',{fetchImpl});assert.ok(phrase);
 assert.equal(online,0);
});
test('a failed dictionary shard still permits online fallback',async()=>{
 const result=await lookupReadingWord('zzyy test phrase',{fetchImpl:async url=>{
  if(url.startsWith('/dictionary/'))throw Error('asset unavailable');
  return Response.json({zh:'测试短语',source:'fallback'});
 }});
 assert.equal(result.zh,'测试短语');
});
test('Chinese validation rejects English quota errors and online lookup survives a failed provider',async()=>{
 assert.equal(validChinese('MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS'),false);
 assert.equal(validChinese('hello'),false);assert.equal(validChinese('中文释义'),true);
 const result=await onlineLookup('unusual phrase',{fetchImpl:async url=>url.includes('mymemory')?Response.json({responseStatus:429,quotaFinished:true}):Response.json([[['不寻常的短语','unusual phrase']]])});
 assert.equal(result.zh,'不寻常的短语');
 await assert.rejects(onlineLookup('test',{fetchImpl:async()=>{throw Error('offline');}}),/暂未查到/);
});
test('dictionary build contains valid shards and no HTML or missing translations',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../../public/dictionary/manifest.json',import.meta.url),'utf8'));
 assert.ok(manifest.entries>750000);let total=0;
 for(const file of await readdir(new URL('../../public/dictionary/',import.meta.url))){
  if(file==='manifest.json')continue;
  assert.match(file,/^[a-z][a-z_]\.json$/);
  const rows=JSON.parse(await readFile(new URL('../../public/dictionary/'+file,import.meta.url),'utf8'));
  total+=Object.keys(rows).length;
 }
 assert.equal(total,manifest.entries);
});
test('short pronunciation automatically uses a working audio provider and rejects HTML errors',async()=>{
 let calls=0;const result=await fetchPronunciation('figure out','en-GB',{fetchImpl:async url=>{
  calls++;if(url.includes('youdao')){assert.match(url,/type=1/);return new Response('<html>unavailable</html>',{headers:{'Content-Type':'text/html'}});}
  return new Response(new Uint8Array(500),{headers:{'Content-Type':'audio/mpeg'}});
 }});
 assert.equal(calls,2);assert.equal(result.audio.length,500);
});
test('Edge request uses maintained endpoint and SSML timestamp format',async()=>{
 const url=new URL(await edgeConnectionURL());
 assert.equal(url.hostname,'speech.platform.bing.com');assert.ok(url.searchParams.has('TrustedClientToken'));
 assert.match(edgeMessages('a < b','en-US-AvaNeural')[1],/X-Timestamp:[A-Z][a-z]{2} [A-Z][a-z]{2} \d{2} \d{4}.*\)Z\r\n/);
 assert.match(edgeMessages('a < b','en-US-AvaNeural')[1],/a &lt; b/);
});
test('cloud failure falls back automatically and avoids retrying the failed service on every click',async()=>{
 let cloud=0,device=0;
 const player=createSpeechFallback({cloudPlayer:{speak:async()=>{cloud++;return {ok:false};}},devicePlayer:{speak:async()=>{device++;return {ok:true};}},getBackupVoice:()=>({cloud:true}),now:()=>1000});
 const input={text:'figure out',voice:{cloud:true},lang:'en-US',rate:.65};
 assert.equal((await player.speak(input)).ok,true);assert.equal((await player.speak(input)).ok,true);
 assert.equal(cloud,1);assert.equal(device,2);
});
test('cancelling a failed cloud request does not start a stale device utterance',async()=>{
 let device=0;const player=createSpeechFallback({cloudPlayer:{speak:async()=>({ok:false})},devicePlayer:{speak:async()=>{device++;return {ok:true};}},getBackupVoice:()=>({cloud:true})});
 await player.speak({text:'old word',voice:{cloud:true},lang:'en-US',rate:1,isCurrent:()=>false});assert.equal(device,0);
});
test('device fallback uses a real device voice, supports slow speech, and returns engine errors',async()=>{
 class Utterance{constructor(text){this.text=text;}}
 const voice={voiceURI:'device:1',lang:'en-US',name:'Device English'},spoken=[];
 const synthesis={getVoices:()=>[voice],cancel(){},resume(){},speak(u){spoken.push(u);queueMicrotask(()=>{u.onstart();u.onend();});}};
 const player=createDeviceSpeechPlayer({synthesis,Utterance});
 assert.equal((await player.speak('hello',{voice:{cloud:true},rate:.65})).ok,true);
 assert.equal(spoken[0].voice,voice);assert.equal(spoken[0].rate,.65);
 const broken=createDeviceSpeechPlayer({synthesis:{...synthesis,speak(u){queueMicrotask(()=>u.onerror({error:'synthesis-failed'}));}},Utterance});
 assert.equal((await broken.speak('hello')).ok,false);
});
test('silent device engines time out, can be cancelled, and gesture restrictions allow resume',async()=>{
 class Utterance{constructor(text){this.text=text;}}
 const base={getVoices:()=>[],cancel(){},resume(){},speak(){}};
 const player=createDeviceSpeechPlayer({synthesis:base,Utterance,startTimeoutMs:5});
 assert.equal((await player.speak('hello')).ok,false);
 const pending=player.speak('cancel');player.stop();assert.equal((await pending).cancelled,true);
 let calls=0,paused=false;
 const retry=createDeviceSpeechPlayer({synthesis:{...base,speak(u){calls++;queueMicrotask(()=>{if(calls===1)u.onerror({error:'not-allowed'});else{u.onstart();u.onend();}});}},Utterance,onStatus:kind=>{if(kind==='paused')paused=true;}});
 const playback=retry.speak('hello');await new Promise(resolve=>setImmediate(resolve));assert.equal(paused,true);retry.continuePlayback();assert.equal((await playback).ok,true);
});
test('cloud audio reports failed requests instead of swallowing them',async()=>{
 const audio={play:()=>Promise.resolve(),pause(){},load(){},removeAttribute(){}};
 const player=createCloudSpeechPlayer({createAudio:()=>audio,fetchImpl:async()=>Response.json({error:'upstream unavailable'},{status:502})});
 const result=await player.speak('hello',{shortName:'en-US-AvaNeural'});
 assert.equal(result.ok,false);assert.equal(result.remainingText,'hello');player.stop();
});
test('quiz uses only supplied favorites, deduplicates entries, and never offers duplicate meanings',()=>{
 const favorites=[{en:'figure out',zh:'弄明白'},{en:'Figure out',zh:'弄明白'},{en:'cat',zh:'猫'},{en:'feline',zh:'猫'}];
 const questions=createWordbookQuestions(favorites,{mode:'meaning',limit:20});
 assert.equal(questions.length,3);assert.equal(new Set(questions.map(q=>q.key)).size,3);
 for(const q of questions){assert.ok(q.options.includes(q.zh));assert.equal(new Set(q.options).size,q.options.length);}
 assert.deepEqual(createWordbookQuestions([{en:'cat',zh:'猫'}],{mode:'meaning'}),[]);
});
test('spelling grading accepts capitalization, smart apostrophes and extra spaces but rejects wrong answers',()=>{
 assert.ok(gradeQuizAnswer({mode:'spelling',en:'Figure out'},'  FIGURE   OUT. '));
 assert.ok(gradeQuizAnswer({mode:'spelling',en:"don't"},'DON’T'));
 assert.equal(gradeQuizAnswer({mode:'listening',en:'their'},'there'),false);
 assert.equal(gradeQuizAnswer({mode:'spelling',en:'cat'},''),false);
});
test('reading collections include saved phrases as quiz material',()=>{
 const entries=readingWordEntries({text:'We figure out the answer.',saved:[{kind:'phrase',en:'figure out',zh:'弄明白',context:'We figure out the answer.'}]});
 assert.equal(entries.length,1);assert.equal(entries[0].en,'figure out');
});
const attempt=(word='cat',answer='cat',id=crypto.randomUUID())=>({id,answers:[{en:word,zh:'中文释义',mode:'spelling',answer}]});
test('server grades answers, handles legitimate prototype names and deduplicates retries',()=>{
 const a=validateQuizAttempt({...attempt(),answers:[{en:'constructor',zh:'构造函数',mode:'spelling',answer:'WRONG',correct:true}]});
 let p=applyQuizAttempt(emptyQuizProgress(),a);assert.equal(p.correct,0);assert.equal(p.words.constructor.wrong,1);
 p=applyQuizAttempt(p,a);assert.equal(p.rounds,1);
 assert.throws(()=>validateQuizAttempt({id:crypto.randomUUID(),answers:[]}));
});
test('account quiz progress preserves concurrent results, keeps accounts separate, and clears corrected wrong words',async()=>{
 const data=new Map();let serial=0;
 const bucket={
  async get(key){const item=data.get(key);return item?{etag:item.etag,json:async()=>structuredClone(item.value)}:null;},
  async put(key,text,{onlyIf}){
   const item=data.get(key);
   if(onlyIf.etagMatches&&item?.etag!==onlyIf.etagMatches||onlyIf.etagDoesNotMatch==='*'&&item)return null;
   data.set(key,{etag:String(++serial),value:JSON.parse(text)});return {etag:String(serial)};
  },
 };
 const a=attempt('cat','wrong'),b=attempt('dog','dog');
 await Promise.all([saveQuizAttempt(bucket,'one',a),saveQuizAttempt(bucket,'one',b)]);
 let p=await readQuizProgress(bucket,'one');assert.equal(p.rounds,2);assert.equal(p.answered,2);assert.equal(p.correct,1);
 await saveQuizAttempt(bucket,'one',a);assert.equal((await readQuizProgress(bucket,'one')).rounds,2);
 await saveQuizAttempt(bucket,'one',attempt('cat'));p=await readQuizProgress(bucket,'one');assert.equal(p.words.cat.lastCorrect,true);
 assert.equal((await readQuizProgress(bucket,'two')).rounds,0);
});
