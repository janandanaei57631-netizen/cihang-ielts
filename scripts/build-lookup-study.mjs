import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
const root=new URL('../public/',import.meta.url),topics=JSON.parse(await readFile(new URL('data/topics.json',root),'utf8'));
const clean=value=>typeof value==='string'&&!/^(待补充|待核查|暂无)/.test(value)&&value.trim()?value.trim():'';
const prefix=word=>word.toLowerCase().replace(/[^a-z]/g,'').slice(0,2).padEnd(2,'_');
const buckets=new Map(),ranked=[];
for(const file of (await readdir(new URL('data/',root))).filter(f=>/^details-\d+\.json$/.test(f)).sort()){
 const rows=JSON.parse(await readFile(new URL('data/'+file,root),'utf8'));
 for(const row of Object.values(rows)){
  const en=row['单词'].toLowerCase(),key=prefix(en),examples=[];
  if(clean(row['英文例句']))examples.push({en:row['英文例句'],zh:clean(row['例句翻译']),source:row['例句来源']??'',label:row['例句类型']??'原始用例'});
  const collocations=(topics.collocations??[]).filter(c=>c[3]===en||c[1]===en).map(c=>({en:c[1],zh:c[2],source:c[6]}));
  const morphemes=(topics.morphemes??[]).filter(m=>m[4].split(/,\s*/).some(example=>example.toLowerCase()===en)).map(m=>({form:m[1],kind:m[2],meaning:m[3],note:m[5],source:m[6]}));
  if(!buckets.has(key))buckets.set(key,{});
  buckets.get(key)[en]={examples,collocations,morphemes,forms:clean(row['词形变化']),derived:clean(row['派生词'])};
  const ranks=[row['BNC顺位'],row['FRQ顺位']].filter(n=>Number.isFinite(n)&&n>0);
  if(ranks.length)ranked.push({en,rank:Math.min(...ranks),entry:[row['中文释义'],row.IPA==='待补充'?'':row.IPA,'']});
 }
}
await mkdir(new URL('dictionary-study/',root),{recursive:true});
for(const [key,rows] of buckets)await writeFile(new URL('dictionary-study/'+key+'.json',root),JSON.stringify(rows));
const core=Object.fromEntries(ranked.sort((a,b)=>a.rank-b.rank||a.en.localeCompare(b.en)).slice(0,512).map(row=>[row.en,row.entry]));
await writeFile(new URL('dictionary-core.json',root),JSON.stringify(core));
console.log(JSON.stringify({studyWords:[...buckets.values()].reduce((n,rows)=>n+Object.keys(rows).length,0),shards:buckets.size,highFrequencyWords:Object.keys(core).length}));
