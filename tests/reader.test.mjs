import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyzeText,tokenize,resolveWord,sentenceAt,cleanText,validateReadingDocument,MAX_TEXT} from '../public/reader-engine.js';
import {EXTRA_PHRASES} from '../public/reader-phrases.js';
import {rtfText} from '../public/reader-import.js';
const forms=JSON.parse(readFileSync(new URL('../public/reader-forms.json',import.meta.url),'utf8'));
test('Reading keeps exact offsets, punctuation, apostrophes and hyphenated words',()=>{
 const text="It’s a long-term plan.\nThey carried out research.";
 for(const t of tokenize(text))assert.equal(text.slice(t.start,t.end),t.word);
 assert.equal(tokenize(text)[0].key,"it's");assert.equal(tokenize(text)[2].word,'long-term');
 assert.equal(sentenceAt(text,text.indexOf('carried')).text,'They carried out research.');
 assert.equal(cleanText('  con-\ntribute\r\n\r\n to learning  '),'contribute\n\n to learning');
});
test('Read-aloud clauses end at commas and span every wrapped line',()=>{
 const text='Reading every\nday improves\nyour vocabulary,\nso keep a\nshort daily routine. Another sentence follows.';
 assert.equal(sentenceAt(text,text.indexOf('improves')).text,'Reading every day improves your vocabulary,');
 assert.equal(sentenceAt(text,text.indexOf('vocabulary')).text,'Reading every day improves your vocabulary,');
 assert.equal(sentenceAt(text,text.indexOf('routine')).text,'so keep a short daily routine.');
 const range=sentenceAt(text,text.indexOf('vocabulary'));assert.equal(text.slice(range.start,range.end).replace(/\s+/g,' '),range.text);
});
test('Chinese commas, sentence endings and quoted clauses stay complete',()=>{
 const text='第一行\n继续阅读，第二个\n分句。He said, “Read\nmore!” Next.';
 assert.equal(sentenceAt(text,text.indexOf('阅读')).text,'第一行 继续阅读，');
 assert.equal(sentenceAt(text,text.indexOf('分句')).text,'第二个 分句。');
 assert.equal(sentenceAt(text,text.indexOf('more')).text,'“Read more!”');
});
test('Numeric punctuation and abbreviations do not create false fragments',()=>{
 const text='Dr. Brown read 1,200 pages\nat a rate of 2.5 pages per minute, then rested.';
 assert.equal(sentenceAt(text,text.indexOf('rate')).text,'Dr. Brown read 1,200 pages at a rate of 2.5 pages per minute,');
});
test('Long clauses are complete instead of cut at the old character limit',()=>{
 const text=Array(250).fill('learning').join('\n')+', next part without final punctuation';
 const result=sentenceAt(text,text.indexOf('learning',600));assert.equal(result.text,Array(250).fill('learning').join(' ')+',');
 assert.equal(sentenceAt(text,text.indexOf('next')).text,'next part without final punctuation');
 assert.deepEqual(sentenceAt('',0),{text:'',start:0,end:0});
});
test('Collocations preserve every occurrence and match real inflections',()=>{
 const text='She made a difference. They make a difference. Reading plays an important role. We carried out experiments.';
 const result=analyzeText(text,EXTRA_PHRASES,forms);
 const difference=result.fixed.find(p=>p.en==='make a difference');assert.equal(difference.occurrences.length,2);assert.equal(difference.occurrences[0].text,'made a difference');
 assert.ok(result.fixed.find(p=>p.en==='play an important role'));assert.ok(result.fixed.find(p=>p.en==='carry out'));
 for(const p of result.fixed)for(const o of p.occurrences){assert.equal(text.slice(o.start,o.end),o.text);assert.ok(o.context.includes(o.text));}
});
test('Collocations never bridge sentence boundaries or unrelated punctuation',()=>{
 const result=analyzeText('We make. A difference matters. carry, out. focus\n on learning.',EXTRA_PHRASES,forms);
 assert.ok(!result.fixed.some(p=>p.en==='make a difference'||p.en==='carry out'));
 assert.ok(result.fixed.find(p=>p.en==='focus on'));
});
test('Repeated expressions are listed separately from confirmed teaching phrases',()=>{
 const result=analyzeText('Marine biology matters. Marine biology teaches us. We make progress and make progress.',EXTRA_PHRASES,forms);
 assert.equal(result.repeated.find(p=>p.en==='marine biology').occurrences.length,2);
 assert.ok(!result.repeated.find(p=>p.en==='make progress'));
});
test('Unknown words remain unknown while irregular forms recover their dictionary entries',()=>{
 const dictionary=new Map([['take',{zh:'拿；采取'}],['carry',{zh:'携带'}],['city',{zh:'城市'}]]);
 assert.equal(resolveWord('taken',dictionary,forms).lemma,'take');assert.equal(resolveWord('carried',dictionary,forms).lemma,'carry');assert.equal(resolveWord('cities',dictionary,forms).lemma,'city');
 assert.equal(resolveWord('zzquux',dictionary,forms),null);
});
test('Document validation rejects oversized or invalid IDs and bounds imported notes',()=>{
 assert.throws(()=>validateReadingDocument({id:'../other-account',text:'hello'}));assert.throws(()=>validateReadingDocument({id:'reader-123456',text:'x'.repeat(MAX_TEXT+1)}));
 const d=validateReadingDocument({id:'reader-123456',text:'Hello.',title:'<script>text</script>',saved:[{en:'hello',zh:'你好',context:'Hello.',kind:'word'}]});
 assert.equal(d.saved[0].zh,'你好');assert.equal(d.title,'<script>text</script>'); // Rendering escapes text; storage preserves literal document content.
});
test('RTF imports visible text, Unicode and paragraph breaks without formatting tables',()=>{
 assert.equal(rtfText('{\\rtf1{\\fonttbl{\\f0 Arial;}}Hello \\b world\\b0.\\par \\u20320?\\u22909?}'),'Hello world.\n你好');
});
