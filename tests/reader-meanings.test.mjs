import test from 'node:test';
import assert from 'node:assert/strict';
import {readingMeaning,cleanDictionaryMeaning,localReadingLookup} from '../public/reader-meanings.js';
import {readingWordEntries,collectReadingWords,filterReadingWords} from '../public/reader-wordbook.js';
import {validateReadingDocument} from '../public/reader-engine.js';
import {validateVocabulary,saveVocabulary,readVocabularyPage,editArticleMeaning,readVocabularyRequest} from '../lib/reader-vocabulary.js';

test('Reading corrections remove unrelated first meanings and technical definitions',()=>{
 assert.equal(readingMeaning('graduated','I graduated in 2023.','n. 毕业生, 量杯\nvi. 毕业').zh,'v. 毕业（graduate 的过去式 / 过去分词）');
 assert.equal(readingMeaning('major','My major was 3D animation.','n. 少校').zh,'n. 专业；主修科目');
 assert.equal(readingMeaning('major','A major problem.','n. 少校').zh,'a. 主要的；重要的');
 const includes=readingMeaning('includes','This includes framing,','vt. 包括\n[计] DOS内部命令:其他内容');assert.equal(includes.zh,'v. 包括；包含（include 的第三人称单数）');assert.ok(!includes.otherZh.includes('DOS'));
 assert.equal(cleanDictionaryMeaning('n. 字符\n[计] 字符\n[医] 症状'),'n. 字符');
 assert.equal(readingMeaning('turn','turn problems into research questions.','旋转').zh,'v. 把……转化为……；变成……');
 assert.equal(readingMeaning('express','to express emotion.','n. 快车；快递').zh,'v. 表达；表示');
 assert.equal(readingMeaning('answer',"I'm happy to answer your questions.",'n. 答案').zh,'v. 回答；回应');
});
test('User meanings survive automatic corrections, document validation and old-excerpt loading',()=>{
 const doc={id:'reader-document-meaning',title:'Test',text:'My major was animation.',saved:[{en:'major',zh:'我的专业：动画',context:'My major was animation.',kind:'word',meaningEdited:true}]};
 const validated=validateReadingDocument(doc);assert.equal(validated.saved[0].meaningEdited,true);assert.equal(readingWordEntries(validated)[0].zh,'我的专业：动画');
 assert.equal(readingMeaning('bank','on a river bank.','银行').zh,'n. 河岸');
 assert.equal(readingMeaning('bank','on a river bank.','我自己的解释',{meaningEdited:true}).zh,'我自己的解释');
});
test('Known video words and phrases work without an external translation and unknown words remain unknown',()=>{
 const dictionary=new Map([['carry',{zh:'携带',ipa:'/ˈkæri/',pos:'v.'}]]);
 assert.equal(localReadingLookup('figure out','',dictionary).zh,'弄清楚；想明白；解决');
 assert.ok(localReadingLookup('overwhelmed','',dictionary).zh.includes('不知所措'));
 assert.equal(localReadingLookup('carried','',dictionary,{carried:['carry']}).lemma,'carry');
 assert.equal(localReadingLookup('zzzzunknown','',dictionary),null);
});
function memoryBucket(){
 const data=new Map();let serial=0;
 return {data,async put(key,text,options={}){if(options.onlyIf?.etagMatches!==undefined&&data.get(key)?.etag!==options.onlyIf.etagMatches)return null;const entry={value:JSON.parse(text),etag:String(++serial),customMetadata:options.customMetadata??{}};data.set(key,entry);return entry;},async get(key){const entry=data.get(key);return entry?{...entry,json:async()=>structuredClone(entry.value)}:null;},async list({prefix}){return {objects:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key})),truncated:false};}};
}
test('Video favorites survive reload, deduplicate case and stay isolated from other accounts and articles',async()=>{
 const bucket=memoryBucket(),first=await saveVocabulary(bucket,'A',{en:'Overwhelmed',zh:'不知所措',title:'TED',context:'I feel overwhelmed.'});
 await saveVocabulary(bucket,'A',{en:'overwhelmed',zh:'难以承受的',title:'BBC'});
 const own=await readVocabularyPage(bucket,'A');assert.equal(own.documents.length,1);assert.equal(own.documents[0].id,first.id);assert.equal(own.documents[0].entries[0].zh,'难以承受的');assert.equal((await readVocabularyPage(bucket,'B')).documents.length,0);
 assert.ok([...bucket.data.keys()].every(key=>key.startsWith('reader-vocabulary/A/')));
 const article={id:'reader-document-article',title:'Article',updatedAt:'2026-01-01',entries:[{en:'overwhelmed',zh:'疲惫',context:'Example.'}]};
 const words=collectReadingWords([article,...own.documents]);assert.equal(words.length,1);assert.equal(words[0].sources.length,2);assert.equal(filterReadingWords(words,'','@video').length,1);assert.equal(filterReadingWords(words,'BBC').length,1);
});
test('Article meaning edits preserve the text and other bookmarks and are scoped to the account',async()=>{
 const bucket=memoryBucket(),doc={id:'reader-document-meaning',title:'Original',text:'My major was animation. I graduated.',saved:[{en:'major',zh:'少校',context:'My major was animation.',kind:'word'},{en:'graduated',zh:'毕业',kind:'word'}]};
 await bucket.put('reader/A/'+doc.id+'.json',JSON.stringify(doc),{customMetadata:{title:doc.title,saved:'2',words:'7',format:'TXT'}});
 assert.equal((await editArticleMeaning(bucket,'B',{documentId:doc.id,en:'major',zh:'专业'})).status,404);
 const result=await editArticleMeaning(bucket,'A',{documentId:doc.id,en:'major',zh:'动画专业'});assert.equal(result.document.entries[0].zh,'动画专业');
 const persisted=(await bucket.get('reader/A/'+doc.id+'.json')).value;assert.equal(persisted.text,doc.text);assert.equal(persisted.saved[1].zh,'毕业');assert.equal(persisted.saved[0].meaningEdited,true);
 assert.equal((await editArticleMeaning(bucket,'A',{documentId:doc.id,en:'absent',zh:'不存在'})).status,409);
});
test('Vocabulary validation rejects malformed words, missing meanings and oversized bodies',async()=>{
 assert.throws(()=>validateVocabulary({en:'../other',zh:'test'}));assert.throws(()=>validateVocabulary({en:'hello',zh:''}));assert.throws(()=>validateVocabulary({en:'hello',zh:'你好',context:'x'.repeat(1501)}));
 const req=new Request('https://test/api/reader/vocabulary',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({en:'hello',zh:'你好'})});assert.equal((await readVocabularyRequest(req)).en,'hello');
 await assert.rejects(readVocabularyRequest(new Request('https://test',{method:'POST',headers:{'Content-Type':'application/json'},body:'x'.repeat(8193)})),/过长/);
});
