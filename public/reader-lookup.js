import {localReadingLookup,readingMeaning} from './reader-meanings.js';
import {highFrequencyDictionary} from './lookup-study.js';
const shards=new Map(),pending=new Map(),translations=new Map(),entries=new Map();
export const lookupKey=value=>String(value??'').normalize('NFKC').replace(/[‘’]/g,"'").replace(/[‐‑–—]/g,'-').trim().toLowerCase().replace(/\s+/g,' ');
export function dictionaryPrefix(value){return lookupKey(value).replace(/[^a-z]/g,'').slice(0,2).padEnd(2,'_');}
const aborted=()=>Object.assign(Error('已取消查词'),{name:'AbortError'});
function observe(promise,signal){
 if(!signal)return promise;if(signal.aborted)return Promise.reject(aborted());
 return new Promise((resolve,reject)=>{const stop=()=>reject(aborted());signal.addEventListener('abort',stop,{once:true});promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));});
}
function remember(map,key,value,max){map.delete(key);map.set(key,value);while(map.size>max)map.delete(map.keys().next().value);return value;}
export async function lookupDictionary(en,{signal,fetchImpl=fetch}={}){
 if(signal?.aborted)throw aborted();const key=lookupKey(en),prefix=dictionaryPrefix(key);if(!/^[a-z][a-z_]$/.test(prefix))return null;
 if(entries.has(key))return remember(entries,key,entries.get(key),2048);
 let data=shards.get(prefix);
 if(data)remember(shards,prefix,data,8);
 else{
  let task=pending.get(prefix);
  if(!task){
   task=(async()=>{const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),5000);
    try{const response=await Promise.resolve().then(()=>fetchImpl('/dictionary/'+prefix+'.json',{signal:controller.signal}));if(response.status===404)return {};if(!response.ok)throw Error('词典资料暂时无法读取');const result=await response.json();if(!result||typeof result!=='object'||Array.isArray(result))throw Error('词典资料格式异常');remember(shards,prefix,result,8);return result;}
    finally{clearTimeout(deadline);pending.delete(prefix);}})();pending.set(prefix,task);
  }
  data=await observe(task,signal);
 }
 if(signal?.aborted)throw aborted();const entry=Object.hasOwn(data,key)?data[key]:null;
 if(!Array.isArray(entry)||typeof entry[0]!=='string'||!entry[0])return null;
 return remember(entries,key,{en:key,zh:entry[0],ipa:entry[1]??'',lemma:entry[2]||key,source:'ECDICT 开源英汉词典 · 词典参考义'},2048);
}
export async function prefetchHighFrequency(options={}){const core=await highFrequencyDictionary(options);for(const [key,row] of Object.entries(core)){if(Array.isArray(row)&&row[0])remember(entries,key,{en:key,zh:row[0],ipa:row[1]??'',lemma:row[2]||key,source:'词航高频词 · 站内词典'},2048);}}
function distance(a,b,max=2){if(Math.abs(a.length-b.length)>max)return max+1;let previous=Array.from({length:b.length+1},(_,i)=>i),before=null;for(let i=1;i<=a.length;i++){const row=[i];let min=i;for(let j=1;j<=b.length;j++){row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],before[j-2]+1);min=Math.min(min,row[j]);}if(min>max)return max+1;before=previous;previous=row;}return previous[b.length];}
export async function suggestReadingWords(en,{dictionary=new Map(),signal}={}){
 const key=lookupKey(en);if(key.length<3||key.length>48)return [];
 const candidates=new Map([...dictionary.entries()].map(([word,row])=>[word,row.zh??'']));
 for(const [word,row] of Object.entries(shards.get(dictionaryPrefix(key))??{}))if(!candidates.has(word))candidates.set(word,row[0]);
 const found=[];let n=0;for(const [word,zh] of candidates){if(signal?.aborted)throw aborted();if(++n%256===0)await new Promise(resolve=>setTimeout(resolve,0));if(n>25000)break;if(word===key||Math.abs(word.length-key.length)>2)continue;const score=distance(key,word,key.length<5?1:2);if(score<=(key.length<5?1:2))found.push({en:word,zh:String(zh).slice(0,100),score});}
 return found.sort((a,b)=>a.score-b.score||Math.abs(a.en.length-key.length)-Math.abs(b.en.length-key.length)||a.en.localeCompare(b.en)).slice(0,5);
}
export async function lookupReadingWord(en,{context='',dictionary=new Map(),forms={},signal,fetchImpl=fetch}={}){
 if(signal?.aborted)throw aborted();const key=lookupKey(en),local=localReadingLookup(key,context,dictionary,forms);
 if(local?.zh&&local.zh!=='待补充')return {...local,en};
 let offline=null;
 try{offline=await lookupDictionary(key,{signal,fetchImpl});if(!offline)for(const lemma of forms[key]??[]){offline=await lookupDictionary(lemma,{signal,fetchImpl});if(offline)break;}}
 catch(error){if(signal?.aborted)throw error;}
 if(offline)return {...offline,...readingMeaning(en,context,offline.zh,{lemma:offline.lemma}),en};
 let found=translations.get(key);
 if(!found){
  const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();const timer=setTimeout(abort,12000);
  try{
   const response=await fetchImpl('/api/reader/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({word:key}),signal:controller.signal});
   found=await response.json();if(!response.ok)throw Error(found?.error??'暂未找到这个词，请检查拼写');
   if(typeof found?.zh!=='string'||!found.zh.trim())throw Error('查词没有返回有效释义，请重试');
   remember(translations,key,found,64);
  }catch(error){if(signal?.aborted)throw aborted();return {en,zh:'',missing:true,source:'暂未取得可靠释义',notice:controller.signal.aborted?'在线查词超时，请重试或使用已收藏的离线释义。':String(error.message??'查词暂未连接')+'。请检查拼写或重试。',suggestions:await suggestReadingWords(en,{dictionary,signal})};}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }else remember(translations,key,found,64);
 if(signal?.aborted)throw aborted();return {...found,...readingMeaning(en,context,found.zh),en};
}
