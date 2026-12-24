import {normalizeWord,validateReadingDocument} from '../public/reader-engine.js';
import {readingWordEntries} from '../public/reader-wordbook.js';

export function validateVocabulary(value){
 const en=String(value?.en??'').normalize('NFKC').replace(/[‘’]/g,"'").replace(/[‐‑–—]/g,'-').trim().replace(/\s+/g,' '),zh=String(value?.zh??'').trim();
 if(!/^[A-Za-z][A-Za-z’' -]{0,119}$/.test(en))throw Error('请输入英文单词或短语，最多 120 个字符');
 if(!zh||zh.length>1500)throw Error('请填写释义，最多 1500 个字符');
 const context=String(value.context??'').trim(),title=String(value.title??'').trim()||'英语视频',ipa=String(value.ipa??'').trim();
 if(context.length>1500||title.length>120||ipa.length>120)throw Error('字幕、来源名称或音标过长');
 return {en,zh,context,title,ipa,meaningEdited:true};
}
export async function vocabularyKey(userId,en){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(normalizeWord(en.trim().replace(/\s+/g,' '))));
 const id=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 return {id,key:'reader-vocabulary/'+encodeURIComponent(userId)+'/'+id+'.json'};
}
export function vocabularyDocument(record,id){
 return {id:'video-'+id,title:record.title,sourceType:'video',updatedAt:record.updatedAt,entries:[{en:record.en,zh:record.zh,context:record.context,start:null,ipa:record.ipa,meaningEdited:true,meaningLabel:'我的释义',otherZh:''}]};
}
export async function saveVocabulary(bucket,userId,value){
 const entry=validateVocabulary(value),{id,key}=await vocabularyKey(userId,entry.en),file=await bucket.get(key),existing=file?await file.json():null;
 if(existing&&['zh','context','title','ipa'].every(field=>String(existing[field]??'')===entry[field]))return vocabularyDocument(existing,id);
 if(Object.hasOwn(value,'expectedUpdatedAt')&&value.expectedUpdatedAt!==(existing?.updatedAt??null))throw Object.assign(Error('这个词刚被另一台设备更新，请刷新词本后再编辑；你输入的释义仍会保留'),{status:409});
 const previousTime=Date.parse(existing?.updatedAt??'');const updatedAt=new Date(Math.max(Date.now(),Number.isFinite(previousTime)?previousTime+1:0)).toISOString();
 const saved=await bucket.put(key,JSON.stringify({...entry,updatedAt}),{httpMetadata:{contentType:'application/json; charset=utf-8'},onlyIf:file?{etagMatches:file.etag}:{etagDoesNotMatch:'*'}});
 if(!saved)throw Object.assign(Error('收藏刚被另一台设备更新，请刷新后重试；你输入的释义仍会保留'),{status:409});
 return vocabularyDocument({...entry,updatedAt},id);
}

export async function readVocabularyPage(bucket,userId,cursor){
 const prefix='reader-vocabulary/'+encodeURIComponent(userId)+'/',list=await bucket.list({prefix,limit:50,...(cursor?{cursor}:{})}),documents=[];
 for(let i=0;i<list.objects.length;i+=5){
  const batch=await Promise.all(list.objects.slice(i,i+5).map(async object=>{
   if(!object.key.endsWith('.json'))return null;
   const file=await bucket.get(object.key);if(!file)return null;
   const record=await file.json();return vocabularyDocument(record,object.key.slice(prefix.length,-5));
  }));documents.push(...batch.filter(Boolean));
 }
 return {documents,cursor:list.truncated?list.cursor:null};
}
export async function editArticleMeaning(bucket,userId,value){
 if(!/^[a-zA-Z0-9-]{10,80}$/.test(String(value?.documentId??'')))throw Error('来源文章编号无效');
 const en=String(value.en??'').trim(),zh=String(value.zh??'').trim();
 if(!en||en.length>120||!zh||zh.length>1500)throw Error('请填写有效的单词和释义');
 const key='reader/'+encodeURIComponent(userId)+'/'+value.documentId+'.json',file=await bucket.get(key);
 if(!file)return {error:'来源文章不存在或已删除',status:404};
 const rawDocument=await file.json();
 if(typeof value.expectedUpdatedAt==='string'&&value.expectedUpdatedAt!==(rawDocument.updatedAt??file.uploaded?.toISOString()))return {error:'来源文章已更新，请刷新词本再编辑；你输入的释义仍会保留',status:409};
 const document=validateReadingDocument(rawDocument),saved=document.saved.filter(s=>['word','phrase'].includes(s.kind)&&normalizeWord(s.en)===normalizeWord(en));
 if(!saved.length)return {error:'该单词已从来源文章移除，请刷新词本',status:409};
 for(const entry of saved){entry.zh=zh;entry.meaningEdited=true;}
 const previousTime=Date.parse(rawDocument.updatedAt??'');const updatedAt=new Date(Math.max(Date.now(),Number.isFinite(previousTime)?previousTime+1:0)).toISOString(),result=await bucket.put(key,JSON.stringify({...document,updatedAt}),{
  httpMetadata:{contentType:'application/json; charset=utf-8'},customMetadata:{...file.customMetadata},onlyIf:{etagMatches:file.etag},
 });
 if(!result)return {error:'文章刚被另一台设备更新，请刷新后再修改释义',status:409};
 return {document:{id:document.id,title:document.title,updatedAt,entries:readingWordEntries(document)}};
}
export async function readVocabularyRequest(request){
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw Error('请求格式错误');
 const reader=request.body?.getReader();if(!reader)throw Error('请求没有内容');
 const chunks=[];let size=0;
 for(;;){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>8192){await reader.cancel();throw Error('提交内容过长');}chunks.push(next.value);}
 const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
 return JSON.parse(new TextDecoder().decode(bytes));
}
