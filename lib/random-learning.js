import {normalizeWord} from '../public/reader-engine.js';
import {readWordbookPage} from './reader-wordbook.js';
import {readVocabularyPage} from './reader-vocabulary.js';
import {quizDay} from '../public/quiz-review.js';
const keyFor=user=>'reader-random/'+encodeURIComponent(user)+'/learning.json';
export async function readRandomLearning(bucket,user){const file=await bucket.get(keyFor(user));return file?await file.json():{version:26,documents:[],seen:[],days:{}};}
async function existingWords(bucket,user){const keys=new Set();for(const read of [readWordbookPage,readVocabularyPage]){let cursor=null;const seen=new Set();do{const result=await read(bucket,user,cursor);for(const doc of result.documents)for(const entry of doc.entries)keys.add(normalizeWord(entry.en));cursor=result.cursor;if(cursor){if(seen.has(cursor))throw Error('收藏分页异常，请重试');seen.add(cursor);}}while(cursor);}return keys;}
export function drawRandomLessons(entries,{exclude=new Set(),seen=[],limit=50,random=Math.random}={}){
 const visited=new Set(seen),pool=entries.filter(e=>!exclude.has(normalizeWord(e.en))&&!visited.has(e.id));
 // Stratified shuffle across source-bank learning bands; never a CEFR filter.
 const bands=new Map();for(const row of pool){if(!bands.has(row.level))bands.set(row.level,[]);bands.get(row.level).push(row);}
 const shuffle=values=>{const result=[...values];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;};
 const groups=shuffle([...bands.values()].map(shuffle)),chosen=[];
 while(chosen.length<limit&&groups.some(g=>g.length))for(const group of groups)if(group.length&&chosen.length<limit)chosen.push(group.pop());
 return shuffle(chosen);
}
export async function addRandomLearning(bucket,user,entries,{action='daily',day=quizDay(),random=Math.random}={}){
 if(!['initial','daily'].includes(action))throw Object.assign(Error('随机学习请求无效'),{status:400});
 const excluded=await existingWords(bucket,user);
 for(let attempt=0;attempt<8;attempt++){
  const file=await bucket.get(keyFor(user)),record=file?await file.json():{version:26,documents:[],seen:[],days:{}};
  if(action==='initial'&&record.initialized||record.days[day])return {...record,unchanged:true,todayReady:!!record.days[day],poolSize:entries.length};
  const initial=!record.initialized,selected=drawRandomLessons(entries,{exclude:excluded,seen:record.seen,limit:initial?50:10,random});
  if(!selected.length)return {...record,exhausted:true,poolSize:entries.length};
  const at=new Date().toISOString(),doc={id:'random-'+day+(initial?'-initial':''),title:'随机语境学习 · '+day+(initial?' · 首批'+selected.length:' · 每日'+selected.length+'词'),sourceType:'video',randomLearning:true,updatedAt:at,entries:selected.map(lesson=>({en:lesson.en,zh:lesson.zh,ipa:lesson.ipa,context:lesson.examples[0].en,start:null,meaningEdited:false,meaningLabel:'语境释义',lesson}))};
  const next={...record,initialized:true,documents:[doc,...record.documents],seen:[...record.seen,...selected.map(e=>e.id)],days:{...record.days,[day]:doc.id}};
  const saved=await bucket.put(keyFor(user),JSON.stringify(next),{httpMetadata:{contentType:'application/json; charset=utf-8'},onlyIf:file?{etagMatches:file.etag}:{etagDoesNotMatch:'*'}});
  if(saved)return {...next,added:selected.length,todayReady:true,poolSize:entries.length};
 }
 throw Error('另一台设备正在更新随机词组，请稍后重试；收藏保持不变');
}
