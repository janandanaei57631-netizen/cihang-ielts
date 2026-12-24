import {validateReadingDocument,normalizeWord} from '../public/reader-engine.js';
import {validateVocabulary} from './reader-vocabulary.js';
import {readingWordEntries} from '../public/reader-wordbook.js';
export async function saveReaderBookmark(bucket,userId,input){
 if(!/^[a-zA-Z0-9-]{10,80}$/.test(input?.documentId??'')||!/^[a-f0-9-]{36}$/i.test(input?.id??'')||!['word','phrase'].includes(input?.entry?.kind))throw Error('摘录格式无效');
 const entryChecked=validateVocabulary({...input.entry,title:'bookmark'});input={...input,entry:{...input.entry,en:entryChecked.en,zh:entryChecked.zh,context:entryChecked.context}};
 const key='reader/'+encodeURIComponent(userId)+'/'+input.documentId+'.json',receiptKey='reader-bookmark-ops/'+encodeURIComponent(userId)+'/'+input.id+'.json';
 for(let retry=0;retry<6;retry++){
  const file=await bucket.get(key);if(!file)throw Object.assign(Error('原文章尚未连接，摘录仍保存在本机；请联网重新打开原文章'),{status:404});
  const raw=await file.json(),document=validateReadingDocument(raw),receipt=await bucket.get(receiptKey);if(receipt&&(await receipt.json()).documentId!==input.documentId)throw Error('摘录操作编号不匹配');document.saved=Array.isArray(raw.saved)?raw.saved:document.saved;let etag=file.etag;
  if(!receipt&&!(raw.bookmarkOperationIds??[]).includes(input.id)){
   const candidate=validateReadingDocument({...document,saved:[{...input.entry,savedAt:input.entry.savedAt??new Date().toISOString()}]}),entry=candidate.saved[0];if(!entry)throw Error('摘录内容无效');
   if(!document.saved.some(saved=>saved.kind===entry.kind&&normalizeWord(saved.en)===normalizeWord(entry.en))){if(document.saved.length>=1000)throw Object.assign(Error('原文摘录已满，内容仍在本机，请先核对原文词本'),{status:413});document.saved=[...(raw.saved??[]),entry];}
   const updatedAt=new Date(Math.max(Date.now(),Date.parse(raw.updatedAt??'')+1||0)).toISOString();
   const saved=await bucket.put(key,JSON.stringify({...raw,saved:document.saved,updatedAt,bookmarkOperationIds:[...(raw.bookmarkOperationIds??[]),input.id].slice(-500)}),{httpMetadata:{contentType:'application/json; charset=utf-8'},customMetadata:{...file.customMetadata,saved:String(document.saved.length)},onlyIf:{etagMatches:file.etag}});
   if(!saved)continue;etag=saved.etag;Object.assign(document,{updatedAt});
  }
  await bucket.put(receiptKey,JSON.stringify({documentId:input.documentId,id:input.id}),{httpMetadata:{contentType:'application/json; charset=utf-8'}});
  return {document:{id:document.id,title:document.title,updatedAt:document.updatedAt??raw.updatedAt,sourceType:'document',entries:readingWordEntries(document)},fullDocument:document,etag};
 }
 throw Object.assign(Error('其他设备正在更新原文章，摘录仍在本机队列，请稍后重试'),{status:503});
}
