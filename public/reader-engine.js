export const MAX_TEXT = 600000;
export const WORD_RE = /[A-Za-z]+(?:[’'-][A-Za-z]+)*/g;
export function countWords(text) { let count = 0; for (const word of text.matchAll(WORD_RE)) count++; return count; }
export function normalizeWord(word) { return word.toLowerCase().replace(/’/g, "'"); }
export function tokenize(text) {
  return Array.from(text.matchAll(WORD_RE), m => ({ word: m[0], key: normalizeWord(m[0]), start: m.index, end: m.index + m[0].length }));
}
export function cleanText(text) {
  return String(text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/([A-Za-z])-\n(?=[a-z])/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
}
let contextText=null,contextRanges=[];
function contextBoundary(text,i){
 const char=text[i];if(!/[,，.!?。！？;；]/.test(char))return false;
 if((char===','||char==='.')&&/\d/.test(text[i-1]??'')&&/\d/.test(text[i+1]??''))return false;
 if(char==='.'&&(/[A-Za-z]/.test(text[i-1]??'')&&/[A-Za-z]/.test(text[i+1]??'')||/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|e\.g|i\.e)$/i.test(text.slice(Math.max(0,i-12),i))))return false;
 return true;
}
export function sentenceAt(text, position) {
 if(text!==contextText){
  contextText=text;contextRanges=[];let start=0;
  for(let i=0;i<text.length;i++)if(contextBoundary(text,i)){
   let end=i+1;while(end<text.length&&/[,，.!?。！？;；"”’')\]】》]/.test(text[end]))end++;
   contextRanges.push({start,end});start=end;i=end-1;
  }
  if(start<text.length)contextRanges.push({start,end:text.length});
 }
 const at=Math.max(0,Math.min(text.length-1,Number(position)||0));let low=0,high=contextRanges.length;
 while(low<high){const mid=(low+high)>>>1;if(contextRanges[mid].end<=at)low=mid+1;else high=mid;}
 const range=contextRanges[low]??{start:0,end:text.length};
 if(range.context===undefined){let {start,end}=range;while(start<end&&/\s/.test(text[start]))start++;while(end>start&&/\s/.test(text[end-1]))end--;range.contentStart=start;range.contentEnd=end;range.context=text.slice(start,end).replace(/\s+/g,' ').trim();}
 return {text:range.context,start:range.contentStart,end:range.contentEnd};
}
export function resolveWord(word, dictionary, forms = {}) {
  const key = normalizeWord(word);
  if (dictionary.has(key)) return { entry: dictionary.get(key), lemma: key, inflected: false };
  const candidates = [key.replace(/'s$/, ''), ...(forms[key] ?? []), key.replace(/ies$/, 'y'), key.replace(/s$/, ''), key.replace(/es$/, ''), key.replace(/ing$/, ''), key.replace(/ing$/, 'e'), key.replace(/ed$/, ''), key.replace(/d$/, '')];
  for (const lemma of candidates) if (lemma !== key && dictionary.has(lemma)) return { entry: dictionary.get(lemma), lemma, inflected: true };
  return null;
}
// Match only contiguous phrases across spaces; never join across sentence punctuation.
// The form index preserves ambiguous inflections instead of guessing a single lemma.
export function analyzeText(text, phrases, forms = {}) {
  const tokens = tokenize(text), root = new Map(), results = new Map();
  for (const phrase of phrases) {
    const keys = tokenize(phrase.en).map(t => t.key);
    if (keys.length < 2 || keys.length > 8) continue;
    let node = root;
    for (const key of keys) { if (!node.has(key)) node.set(key, new Map()); node = node.get(key); }
    node.set('$', phrase);
  }
  for (let i = 0; i < tokens.length; i++) {
    let nodes = [root];
    for (let j = i; j < Math.min(i + 8, tokens.length); j++) {
      if (j > i && !/^\s+$/.test(text.slice(tokens[j - 1].end, tokens[j].start))) break;
      const key = tokens[j].key, alternatives = [key, ...(forms[key] ?? [])];
      nodes = [...new Set(nodes.flatMap(n => alternatives.map(k => n.get(k)).filter(Boolean)))];
      if (!nodes.length) break;
      for (const node of nodes) if (node.has('$')) {
        const p = node.get('$'), start = tokens[i].start, end = tokens[j].end;
        if (!results.has(p.en)) results.set(p.en, { ...p, occurrences: [] });
        const found = results.get(p.en);
        const last = found.occurrences.at(-1);
        if (!last || last.start !== start || last.end !== end) found.occurrences.push({ start, end, text: text.slice(start, end), context: sentenceAt(text, start).text });
      }
    }
  }
  const counts = new Map();
  const stop = new Set('a an the to of in on for with by at as and or but is are was were be been being it this that these those i you he she we they his her their our its have has had do does did not from will would can could should may might than then when which who what there also some any all such very more most'.split(' '));
  for (let i = 0; i < tokens.length; i++) for (let n = 2; n <= 4 && i + n <= tokens.length; n++) {
    const group = tokens.slice(i, i + n);
    if (stop.has(group[0].key) || stop.has(group.at(-1).key) || group.every(t => stop.has(t.key))) continue;
    if (group.slice(1).some((t, j) => !/^\s+$/.test(text.slice(group[j].end, t.start)))) continue;
    const key = group.map(t => t.key).join(' ');
    if (!counts.has(key)) counts.set(key, { en: key, occurrences: [] });
    counts.get(key).occurrences.push({ start: group[0].start, end: group.at(-1).end });
  }
  const fixed = [...results.values()].sort((a, b) => b.occurrences.length - a.occurrences.length || a.occurrences[0].start - b.occurrences[0].start);
  const repeated = [...counts.values()].filter(x => x.occurrences.length >= 2 && !fixed.some(f => f.en.includes(x.en))).sort((a, b) => b.occurrences.length - a.occurrences.length || b.en.length - a.en.length);
  return { tokens, fixed, repeated: repeated.filter((x, i) => !repeated.slice(0, i).some(y => y.en.includes(x.en) && y.occurrences.length === x.occurrences.length)).slice(0, 30) };
}
export function validateReadingDocument(value) {
  if (!value || typeof value !== 'object' || typeof value.text !== 'string' || !value.text.trim()) throw Error('文档没有可读取的文字');
  if (value.text.length > MAX_TEXT) throw Error('正文超过 60 万字符，请按章节拆分导入');
  const id = value.id;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{10,80}$/.test(id)) throw Error('文档编号无效');
  const title = String(value.title || '未命名阅读').slice(0, 160);
  const saved = Array.isArray(value.saved) ? value.saved.slice(0, 1000).map(x => ({ en: String(x.en ?? '').slice(0, 120), zh: String(x.zh ?? '').slice(0, 1500), context: String(x.context ?? '').slice(0, 1000), kind: x.kind === 'phrase' ? 'phrase' : 'word', ...(typeof x.savedAt==='string'&&!Number.isNaN(Date.parse(x.savedAt))?{savedAt:x.savedAt}:{}), ...(x.meaningEdited===true?{meaningEdited:true}:{}), ...(Number.isInteger(x.start)&&x.start>=0&&x.start<value.text.length?{start:x.start}:{}) })).filter(x => x.en) : [];
  return { id, title, text: value.text, saved, format: String(value.format || '粘贴文本').slice(0, 30), note: String(value.note || '').slice(0, 1000) };
}
