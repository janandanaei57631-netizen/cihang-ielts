export function normalizeQuizAnswer(value){
 return String(value??'').normalize('NFKC').replace(/[‘’]/g,"'").replace(/[‐‑–—]/g,'-').toLowerCase().trim().replace(/[.!?。！？]+$/,'').replace(/\s+/g,' ');
}
export function gradeQuizAnswer(question,answer){
 return normalizeQuizAnswer(answer)===normalizeQuizAnswer(question.target||(question.mode==='meaning'?question.zh:question.en))&&normalizeQuizAnswer(answer)!=='';
}
export function clozePrompt(question){
 const escaped=String(question.target||question.en).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),pattern=new RegExp('(^|[^A-Za-z])('+escaped+')(?=$|[^A-Za-z])','gi');
 let matched=false;const prompt=String(question.context??'').replace(pattern,(_whole,left)=>{matched=true;return left+'______';});return matched?prompt:null;
}
export function shuffleQuiz(values,random=Math.random){
 const result=[...values];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;
}
export function createWordbookQuestions(words,{mode='spelling',limit=10,random=Math.random}={}){
 const seen=new Set(),pool=[];
 for(const word of words){
  const en=String(word.en??'').trim(),zh=String(word.zh??'').trim(),key=normalizeQuizAnswer(en);
  if(!/^[A-Za-z][A-Za-z’' -]{0,119}$/.test(en)||!zh||zh.length>1500||zh==='暂无释义'||zh==='待补充'||seen.has(key))continue;
  seen.add(key);pool.push({key,en,zh,context:word.context??'',...(word.lesson?{lesson:word.lesson}:{})});
 }
 const canCloze=word=>word.lesson?word.lesson.examples.some(ex=>word.lesson.phrases.some(p=>clozePrompt({target:p.en,context:ex.en}))):!!clozePrompt(word);
 const meanings=[...new Map(pool.map(word=>[normalizeQuizAnswer(word.zh),word.zh])).values()];
 const eligible=mode==='meaning'&&meanings.length<2?[]:mode==='usage'?pool.filter(w=>w.lesson&&canCloze(w)&&pool.some(other=>other.key!==w.key&&other.lesson?.phrases?.length)):mode==='cloze'?pool.filter(canCloze):pool,selected=shuffleQuiz(eligible,random).slice(0,Math.min(200,Math.max(1,Number(limit)||10)));
 const rotation=['meaning','spelling','listening','cloze'],offset=Math.floor(random()*4),schedule=selected.map((_,i)=>rotation[(i+offset)%4]);
 if(mode==='mixed')for(let i=0;i<selected.length;i++){if(schedule[i]!=='cloze'||canCloze(selected[i]))continue;const j=selected.findIndex((word,j)=>j!==i&&schedule[j]!=='cloze'&&canCloze(word));if(j>=0)[selected[i],selected[j]]=[selected[j],selected[i]];else{const replacement=pool.find(word=>canCloze(word)&&!selected.some(q=>q.key===word.key));if(replacement)selected[i]=replacement;else schedule[i]='spelling';}}
 return selected.map((word,i)=>{
  const choices=[word.zh],own=normalizeQuizAnswer(word.zh),offset=Math.floor(random()*meanings.length);
  for(let i=0;i<meanings.length&&choices.length<4;i++){const candidate=meanings[(offset+i)%meanings.length];if(normalizeQuizAnswer(candidate)!==own)choices.push(candidate);}
  const options=shuffleQuiz(choices,random);
  const actual=mode==='mixed'?schedule[i]:mode;
  if(word.lesson&&actual!=='meaning'){const lesson=word.lesson,pairs=lesson.examples.flatMap(ex=>lesson.phrases.filter(p=>clozePrompt({en:word.en,target:p.en,context:ex.en})).map(p=>({p,ex})));if(pairs.length){const {p,ex}=pairs[Math.floor(random()*pairs.length)],usageChoices=[p.en,...shuffleQuiz(pool.filter(w=>w.key!==word.key).flatMap(w=>w.lesson?.phrases?.map(x=>x.en)??[]),random).filter((v,i,a)=>normalizeQuizAnswer(v)!==normalizeQuizAnswer(p.en)&&a.indexOf(v)===i).slice(0,3)];if(actual==='usage'&&usageChoices.length<2)return null;return {key:word.key,en:word.en,zh:word.zh,target:p.en,clue:p.zh,translation:ex.zh,scene:ex.scene,context:ex.en,mode:actual==='meaning'||actual==='usage'?usageChoices.length>1?'usage':'cloze':actual,options:shuffleQuiz(usageChoices,random)};}}
  if(actual==='usage')return null;return {...word,mode:actual==='meaning'&&options.length<2&&mode==='mixed'?'spelling':actual,options};
 }).filter(Boolean);
}
