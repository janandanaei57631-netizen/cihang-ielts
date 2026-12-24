export const REVIEW_VERSION='rules-2026-10-08';
export function writingReview(text,kind='paragraph',lexicon=null){
 const words=text.match(/\b[A-Za-z]+(?:['’-][A-Za-z]+)*\b/g)??[],paragraphs=text.trim().split(/\n\s*\n/).filter(Boolean),issues=[];
 const rules=[
  [/\b(many|several|a few)\s+(informations?|advices?|equipments?|furnitures?|homeworks?)\b/gi,(_,quantifier,noun)=>'a lot of '+noun.replace(/s$/,''),'这些词通常不可数，使用 a lot of 等数量表达，不用 many 或复数 s。'],
  [/\b(an?)\s+(advice|information|equipment|furniture)\b/gi,'a piece of $2','这些词通常不可数；表达一个具体项目可用 a piece of。'],
  [/\b(he|she|it)\s+have\b/gi,'$1 has','第三人称单数作主语时，现在时用 has；引述或特殊句式请人工核对。'],
  [/\b(he|she|it)\s+are\b/gi,'$1 is','第三人称单数通常搭配 is。'],
  [/\bI\s+is\b/g,'I am','I 在现在时中搭配 am。'],
  [/\bpeople\s+is\b/gi,'people are','people 表示人们时是复数。'],
  [/\bdiscuss\s+about\b/gi,'discuss','discuss 是及物动词，直接接讨论的内容。'],
  [/\bdespite\s+of\b/gi,'despite','despite 后直接接名词或动名词。'],
  [/\b(informations|advices|equipments|furnitures|homeworks)\b/gi,m=>m.slice(0,-1),'这些词在通常的学习语境中不可数，不加复数 s。'],
  [/\bmore\s+(better|easier|faster|cheaper)\b/gi,'$1','这些比较级已经表达“更”，通常不再加 more。'],
  [/\bin\s+the\s+other\s+hand\b/gi,'on the other hand','表示“另一方面”的固定表达是 on the other hand。'],
  [/\bdifferent\s+with\b/gi,'different from','表达两者不同，常用 different from。'],
  [/\bevery\s+(students|children|people|workers|teachers|countries)\b/gi,m=>({'every students':'every student','every children':'every child','every people':'every person','every workers':'every worker','every teachers':'every teacher','every countries':'every country'}[m.toLowerCase()]),'every 后通常接单数可数名词。'],
  [/\ba\s+(apple|idea|example|effect|issue|opportunity|increase|improvement|hour|honest)\b/gi,'an $1','不定冠词按读音选择；这些词以元音音素开头。'],
  [/\ban\s+(university|useful|European|user|one)\b/gi,'a $1','这些词通常以辅音音素开头，使用 a。'],
  [/\bi\b/g,'I','第一人称代词 I 要大写。']
 ];
 let revised=text;
 for(const [pattern,replacement,why] of rules){for(const m of text.matchAll(pattern)){issues.push({type:'grammar',start:m.index,length:m[0].length,original:m[0],suggestion:m[0].replace(new RegExp(pattern.source,pattern.flags.replace('g','')),replacement),why});}revised=revised.replace(pattern,replacement);}
 const minWords=kind==='task2'?250:kind==='paragraph'?80:150;
 const checks=[{label:'达到任务最低字数',passed:words.length>=minWords,detail:words.length+' / '+minWords+' 词'},{label:'分段表达',passed:kind==='paragraph'||paragraphs.length>=3,detail:kind==='paragraph'?'短段落练习按内容分段':'建议区分引言、主体与总结；段落数只是结构提示'},{label:'句末标点',passed:!text.trim()||/[.!?]["')\]]?$/.test(text.trim()),detail:'检查最后一句是否完整'}];
 if(lexicon){const unknown=new Map();for(const m of text.matchAll(/\b[a-z]{3,}\b/g)){const word=m[0];if(!lexicon.has(word)&&!lexicon.has(word.replace(/s$/,''))&&!lexicon.has(word.replace(/ed$/,''))&&!lexicon.has(word.replace(/ing$/,''))&&!unknown.has(word))unknown.set(word,m.index);}for(const [word,start] of [...unknown].slice(0,20)){const candidates=[];for(const w of lexicon){if(w[0]===word[0]&&Math.abs(w.length-word.length)<=1&&oneEdit(word,w)){candidates.push(w);if(candidates.length===3)break;}}issues.push({type:'spelling-check',start,length:word.length,original:word,suggestion:candidates.join(' / '),why:'未在学习拼写词表中找到；专名、专业术语和屈折形式可能正确，请核查。'});}}
 const repeated=[...new Set(words.map(w=>w.toLowerCase()))].map(w=>({word:w,count:words.filter(x=>x.toLowerCase()===w).length})).filter(x=>x.count>=4&&!['the','a','an','and','of','to','in','is','are','it','that','for','this','be','with','as','on','can','i','we','they'].includes(x.word)).sort((a,b)=>b.count-a.count).slice(0,8);
 return {version:REVIEW_VERSION,wordCount:words.length,paragraphs:paragraphs.length,minWords,issues,revised,checks,repeated,notice:'基于明确规则的基础纠错与自查，不是完整语法审校、语义批改或雅思评分。自动建议需结合原意核对。'};
}
function oneEdit(a,b){if(a===b)return false;let i=0,j=0,n=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++n>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}return n+(a.length-i)+(b.length-j)<=1;}
export function compareTranscript(expected,actual){const split=s=>String(s).toLowerCase().replace(/[^a-z'\s]/g,' ').trim().split(/\s+/).filter(Boolean),a=split(expected),b=split(actual),matrix=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));for(let i=0;i<=a.length;i++)matrix[i][0]=i;for(let j=0;j<=b.length;j++)matrix[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)matrix[i][j]=Math.min(matrix[i-1][j]+1,matrix[i][j-1]+1,matrix[i-1][j-1]+(a[i-1]===b[j-1]?0:1));const differences=[];let i=a.length,j=b.length;while(i||j){if(i&&j&&a[i-1]===b[j-1]){i--;j--;}else if(i&&j&&matrix[i][j]===matrix[i-1][j-1]+1){differences.unshift({expected:a[--i],heard:b[--j]});}else if(i&&matrix[i][j]===matrix[i-1][j]+1){differences.unshift({expected:a[--i],heard:'缺少'});}else{differences.unshift({expected:'多出',heard:b[--j]});}}return {differences,notice:'这里只比较你填写的转写文本与示范文本，不能据此判断发音准确率。'};}