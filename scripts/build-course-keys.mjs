import fs from 'node:fs';
import {createHash} from 'node:crypto';
const path='public/curriculum-content.json',pack=JSON.parse(fs.readFileSync(path,'utf8'));
const LEVELS=['A1','A2','B1','B2','C1','C2'];
if(pack.levels.length!==6||pack.levels.some((l,i)=>l.id!==LEVELS[i]||l.units.length!==3))throw Error('课程尚未完成，不生成发布数据');
const idSet=new Set(),course={},placement={};
const rotate=q=>{const old=[...q.choices],answer=old[q.answer],n=createHash('sha256').update(q.id).digest()[0]%old.length;q.choices=old.slice(n).concat(old.slice(0,n));q.answer=q.choices.indexOf(answer);};
for(const l of pack.levels)for(const [order,u] of l.units.entries()){
 if(!pack.generated){
  u.vocabularyQuestions=u.vocabulary.map((v,n)=>{const choices=[v.meaning,...u.vocabulary.filter((_,i)=>i!==n).slice((n+1)%6,(n+1)%6+3).map(w=>w.meaning)];if(choices.length!==4||new Set(choices).size!==4)throw Error('词义选项重复或不足：'+u.id);return {id:u.id+'-v-'+(n+1),prompt:`${v.word} (${v.pos}) 在本单元中的词义是？`,choices,answer:0,explanation:`本单元义项：${v.meaning}。示例：${v.example}`,evidence:v.example};});
  for(const q of [...u.vocabularyQuestions,...u.grammar.questions,...u.reading.questions,...u.listening.questions])rotate(q);
 }
 const key={level:l.id,order};
 for(const skill of ['vocabulary','grammar','reading','listening']){const qs=skill==='vocabulary'?u.vocabularyQuestions:u[skill].questions;key[skill]=qs.map(q=>{if(idSet.has(q.id)||!Number.isInteger(q.answer)||!q.choices[q.answer]||new Set(q.choices).size!==q.choices.length)throw Error('题目编号或答案异常：'+q.id);idSet.add(q.id);if(skill==='reading'||skill==='listening'){if(!u[skill].text.includes(q.evidence))throw Error('原文不含证据：'+q.id);}return {id:q.id,answer:q.answer,choicesCount:q.choices.length};});}
 key.speaking={minWords:[20,30,50,70,90,110][LEVELS.indexOf(l.id)],rubricCount:u.speaking.rubric.length};
 key.writing={minWords:u.writing.minWords,rubricCount:u.writing.rubric.length};course[u.id]=key;
}
if(!pack.generated){pack.placement={title:'48题教学起点定位',notice:'小样本教学定位，不是 CEFR 标准化考试；不评估口语写作能力。',questions:[]};for(const l of pack.levels){const u=l.units[2];for(const skill of ['vocabulary','grammar','reading','listening']){const qs=skill==='vocabulary'?u.vocabularyQuestions:u[skill].questions;for(const [i,q] of qs.slice(0,2).entries()){pack.placement.questions.push({...q,id:'p-'+l.id.toLowerCase()+'-'+skill+'-'+(i+1),level:l.id,skill,...(skill==='reading'||skill==='listening'?{text:u[skill].text}: {})});}}}pack.generated=1;}
for(const q of pack.placement.questions)placement[q.id]={level:q.level,skill:q.skill,answer:q.answer,choicesCount:q.choices.length};
if(Object.keys(placement).length!==48)throw Error('定位题目必须为48道');
function checkText(v){if(typeof v==='string'&&/\?{3,}|\uFFFD/.test(v))throw Error('课程包含损坏文字：'+v.slice(0,50));if(Array.isArray(v))v.forEach(checkText);else if(v&&typeof v==='object')Object.values(v).forEach(checkText);}
checkText(pack);fs.writeFileSync(path,JSON.stringify(pack));fs.writeFileSync('public/curriculum-key.js',`// 原创教学课程题目键；与内容文件同步生成。\nexport const LEVELS=${JSON.stringify(LEVELS)};\nexport const COURSE_KEYS=${JSON.stringify(course)};\nexport const PLACEMENT_KEYS=${JSON.stringify(placement)};\n`);
console.log(JSON.stringify({levels:6,units:18,courseQuestions:idSet.size,placementQuestions:48}));
