import {normalizeWord,sentenceAt} from './reader-engine.js';
import {readingMeaning} from './reader-meanings.js';

export function readingWordEntries(document){
 const text=String(document.text??'');
 return (document.saved??[]).filter(s=>s.en?.trim()).map(saved=>{
  let start=Number.isInteger(saved.start)?saved.start:null;
  if(start===null&&saved.context){const base=text.indexOf(saved.context);if(base>=0){const inside=saved.context.toLowerCase().indexOf(saved.en.toLowerCase());if(inside>=0)start=base+inside;}}
  const context=start!==null&&start>=0&&start<text.length?sentenceAt(text,start).text:String(saved.context??'').replace(/\s+/g,' ');
  return {en:saved.en.trim(),...readingMeaning(saved.en,context,saved.zh,{meaningEdited:saved.meaningEdited}),...(saved.zh?{zh:saved.zh}:{}),meaningEdited:saved.meaningEdited===true,...(saved.savedAt?{savedAt:saved.savedAt}:{}),context:context.length>1500?context.slice(0,1500)+'…':context,start};
 });
}
// Old snapshots lack per-word timestamps. Their document update time is a
// deterministic approximation, never a claim of exact first-save history.
export function collectReadingWords(documents){
 const byWord=new Map();
 for(const document of documents){for(const entry of document.entries??[]){
  const key=normalizeWord(entry.en.trim());let row=byWord.get(key);
  const source={documentId:document.id,title:document.title,sourceType:document.sourceType??'document',updatedAt:document.updatedAt,randomLearning:!!document.randomLearning,...entry};
  if(!row){row={key,en:entry.en,zh:entry.zh,updatedAt:document.updatedAt,sources:[]};byWord.set(key,row);}
  if(!row.sources.some(s=>s.documentId===document.id))row.sources.push(source);
 }}
 for(const row of byWord.values()){
  row.sources.sort((a,b)=>String(a.savedAt??a.updatedAt??'').localeCompare(String(b.savedAt??b.updatedAt??''))||String(a.documentId).localeCompare(String(b.documentId)));
  const first=row.sources[0];if(first.randomLearning){const custom=row.sources.find(s=>s.sourceType==='video'&&!s.randomLearning&&s.meaningEdited&&s.title===first.title);if(custom){row.sources.splice(row.sources.indexOf(custom),1);row.sources.unshift({...custom,lesson:first.lesson});}}const canonical=row.sources[0];row.en=canonical.en;row.zh=canonical.zh;row.updatedAt=canonical.updatedAt;
 }
 for(const doc of documents){if(!Array.isArray(doc.tokenKeys))continue;for(const key of doc.tokenKeys){const row=byWord.get(key);if(row&&!row.sources.some(s=>s.documentId===doc.id))row.sources.push({...row.sources[0],documentId:doc.id,title:doc.title,sourceType:'occurrence',start:null,occurrence:true});}}
 return [...byWord.values()].sort((a,b)=>String(b.updatedAt??'').localeCompare(String(a.updatedAt??'')));
}
const searchIndexes=new WeakMap();
export function createWordbookSearch(words){let cached=searchIndexes.get(words);if(cached)return cached;cached=words.map(word=>({word,text:[word.en,word.zh,...word.sources.flatMap(s=>[s.en,s.zh,s.title,...(s.lesson?.phrases??[]).flatMap(p=>[p.en,p.zh]),...(s.lesson?.examples??[]).flatMap(ex=>[ex.en,ex.zh,ex.scene])])].join('\n').toLowerCase(),sources:new Set(word.sources.flatMap(s=>[s.documentId,...(s.sourceType==='video'?['@video']:[])]))}));searchIndexes.set(words,cached);return cached;}
export function filterReadingWords(words,query='',documentId=''){
 const key=query.trim().toLowerCase();return createWordbookSearch(words).filter(row=>(!documentId||row.sources.has(documentId))&&(!key||row.text.includes(key))).map(row=>row.word);
}
