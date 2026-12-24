import {readFile,writeFile} from 'node:fs/promises';
const index=JSON.parse(await readFile(new URL('../public/data/index.json',import.meta.url),'utf8'));
const words=new Map(index.words.map(r=>[r[1],r]));
const lines=(await readFile(new URL('../content/random-lessons.tsv',import.meta.url),'utf8')).trim().split('\n');
const entries=lines.map(line=>{const [en,zh,p1,z1,p2,z2,sentence,translation,scene]=line.split('|'),row=words.get(en);if(!row)throw Error('Not in 12000 bank: '+en);if(!sentence.toLowerCase().includes(p1.toLowerCase())&&!sentence.toLowerCase().includes(p2.toLowerCase()))throw Error('No phrase in sentence: '+en);return {id:row[0],en,zh,ipa:row[2],level:row[6],phrases:[{en:p1,zh:z1},{en:p2,zh:z2}],examples:[{en:sentence,zh:translation,scene}],source:'词航原创语境练习；词头与音标来自本站12000词库；非官方真题'};});
if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('Duplicate word');
await writeFile(new URL('../public/random-lessons.json',import.meta.url),JSON.stringify({version:26,entries}));
console.log(JSON.stringify({entries:entries.length,levels:[...new Set(entries.map(e=>e.level))]}));
