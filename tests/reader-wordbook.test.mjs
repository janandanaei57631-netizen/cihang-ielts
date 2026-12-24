import test from 'node:test';
import assert from 'node:assert/strict';
import {readingWordEntries,collectReadingWords,filterReadingWords} from '../public/reader-wordbook.js';
import {validateReadingDocument} from '../public/reader-engine.js';
import {readWordbookPage} from '../lib/reader-wordbook.js';

const document={id:'reader-document-1',title:'Daily reading',updatedAt:'2026-10-14T00:00:00Z',text:'Reading every\nday improves\nyour vocabulary, so keep going.',saved:[{en:'vocabulary',zh:'词汇',context:'your vocabulary',kind:'word'},{en:'keep going',zh:'继续',context:'so keep going.',kind:'phrase'}]};
test('Old excerpts join the wordbook and their wrapped context becomes a complete clause',()=>{
 const [word]=readingWordEntries(document);assert.equal(readingWordEntries(document).length,2);assert.equal(readingWordEntries(document)[1].en,'keep going');assert.equal(word.en,'vocabulary');assert.equal(word.context,'Reading every day improves your vocabulary,');assert.equal(word.start,document.text.indexOf('vocabulary'));
});
test('Saved word positions survive validation and out-of-range positions are dropped',()=>{
 const source={...document,saved:[{...document.saved[0],start:document.text.indexOf('vocabulary')}]};
 assert.equal(validateReadingDocument(source).saved[0].start,source.saved[0].start);
 assert.ok(!Object.hasOwn(validateReadingDocument({...source,saved:[{...source.saved[0],start:9999}]}).saved[0],'start'));
});
test('Words deduplicate across articles while keeping meanings and every source',()=>{
 const documents=[{...document,entries:readingWordEntries(document)},{id:'reader-document-2',title:'Academic vocabulary',updatedAt:'2026-10-14T01:00:00Z',entries:[{en:'Vocabulary',zh:'词汇量',context:'Vocabulary matters.',start:0}]}];
 const words=collectReadingWords(documents);assert.equal(words.length,2);assert.ok(words.some(w=>w.en==='keep going'));assert.equal(words[0].sources.length,2);assert.equal(words[0].sources[0].documentId,'reader-document-1');
 assert.equal(filterReadingWords(words,'词汇').length,1);assert.equal(filterReadingWords(words,'daily').length,2);assert.equal(filterReadingWords(words,'',document.id).length,2);assert.equal(filterReadingWords(words,'nonexistent').length,0);
 const other={key:'improves',en:'improves',zh:'改善',sources:[{documentId:'reader-other',en:'improves',zh:'改善',title:'Another article',context:'Reading improves vocabulary.'}]};assert.equal(filterReadingWords([...words,other],'vocabulary').length,1);
});
test('Paged wordbook reads remain scoped to the signed-in account and exclude full documents',async()=>{
 const calls=[],bucket={async list(options){calls.push(options);return {objects:[{key:options.prefix+'reader-document-1.json',customMetadata:{saved:'2'},uploaded:new Date(document.updatedAt)},{key:options.prefix+'reader-document-0.json',customMetadata:{saved:'0'},uploaded:new Date()}],truncated:true,cursor:'page-two'};},async get(key){return {json:async()=>key.endsWith('reader-document-0.json')?{id:'reader-document-0',title:'未摘录文章',text:'A bank.',saved:[]}:document};}};
 const result=await readWordbookPage(bucket,'A','page-one');assert.equal(calls[0].prefix,'reader/A/');assert.equal(calls[0].cursor,'page-one');assert.equal(result.cursor,'page-two');assert.equal(result.documents.length,2);assert.ok(!Object.hasOwn(result.documents[0],'text'));assert.equal(result.documents[0].entries.length,2);assert.deepEqual(result.documents[1].tokenKeys,['a','bank']);
});
test('A temporarily unavailable source is an error instead of an empty successful wordbook',async()=>{
 await assert.rejects(readWordbookPage({async list(){throw Error('offline');}},'A'),/offline/);
});
