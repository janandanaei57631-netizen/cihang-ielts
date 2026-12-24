import {tokenize} from '../public/reader-engine.js';
import {readingWordEntries} from '../public/reader-wordbook.js';

export async function readWordbookPage(bucket,userId,cursor){
 const prefix='reader/'+encodeURIComponent(userId)+'/';
 const listed=await bucket.list({prefix,include:['customMetadata'],limit:12,...(cursor?{cursor}:{})});
 const objects=listed.objects.filter(o=>o.key.endsWith('.json')),documents=[];
 for(let i=0;i<objects.length;i+=3){
  const batch=await Promise.all(objects.slice(i,i+3).map(async object=>{
   const file=await bucket.get(object.key);if(!file)return null;
   const document=await file.json(),entries=readingWordEntries(document);return {id:document.id,title:document.title,updatedAt:document.updatedAt??object.uploaded.toISOString(),entries,tokenKeys:[...new Set(tokenize(document.text??'').map(t=>t.key))]};
  }));documents.push(...batch.filter(Boolean));
 }
 return {documents,cursor:listed.truncated?listed.cursor:null};
}
