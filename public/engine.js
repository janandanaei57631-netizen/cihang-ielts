import {ensureLearning,planFor,validateLearningEvent,applyLearningEvent,restoreLearningBackup,mergeLearning} from './learning.js';
export const INTERVALS=[1,3,7,14,30,60];
export const DEFAULT_CONFIG={learningTrack:'cefr',newTarget:100,reviewTarget:200,minutes:240,readingMode:'normal',rate:1,accent:'en-US',voiceURI:'',speechStyle:'natural',startLevel:'全部',examDate:'',targetBand:'',adaptive:true,testType:'academic'};
export function dayKey(d=new Date()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(p=>[p.type,p.value]));return `${p.year}-${p.month}-${p.day}`;}
export function addDays(day,n){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function freshState(){return {version:1,config:{...DEFAULT_CONFIG},words:{},days:{},notes:{},created:dayKey(),attempts:{},mistakes:{},trainingMistakes:{},writing:{},speaking:{}};}
export function dayLog(state,day=dayKey()){return state.days[day]??={new:[],review:[],sentences:[],output:false,outputText:'',seconds:0,blocks:{}};}
export function rateWord(state,id,rating,mode,day=dayKey()){
 const prior=state.words[id];const stage=rating<2?0:prior?.last===day?prior.stage:Math.min((prior?.stage??-1)+1,5);
 state.words[id]={rating,stage,due:addDays(day,INTERVALS[stage]),first:prior?.first??day,last:day,reps:(prior?.reps??0)+1};
 const log=dayLog(state,day);const kind=mode==='new'&&(!prior||prior.first===day)?'new':'review';
 if(!log[kind].includes(id))log[kind].push(id);
 return state.words[id];
}
export function dailyStats(state,day=dayKey()){
 const log=dayLog(state,day),seen=Object.keys(state.words).length;
 const reviewGoal=Math.min(state.config.reviewTarget,seen);
 const newGoal=Math.min(planFor(state,day).newTarget,12000-seen+log.new.length);
 const wordsDone=newGoal?Math.min(1,log.new.length/newGoal):0;
 const reviewDone=reviewGoal?Math.min(1,log.review.length/reviewGoal):0;
 let todayAttempts=Object.values(state.attempts??{}).filter(a=>a.day===day),readingDone=todayAttempts.filter(a=>a.type==='training'&&a.skill==='reading').length,listeningDone=todayAttempts.filter(a=>a.type==='training'&&a.skill==='listening').length,speakingDone=Object.values(state.speaking??{}).filter(a=>a.day===day).length,writingDone=Object.values(state.writing??{}).filter(a=>a.day===day&&a.complete).length;
 const courseTests=Object.values(state.curriculum?.attempts??{}).filter(a=>a.day===day);readingDone+=courseTests.filter(a=>a.skill==='reading').length;listeningDone+=courseTests.filter(a=>a.skill==='listening').length;speakingDone+=Object.values(state.curriculum?.outputs??{}).filter(o=>o.speaking?.day===day).length;writingDone+=Object.values(state.curriculum?.outputs??{}).filter(o=>o.writing?.day===day).length;
 const listening=Math.min(1,listeningDone||log.sentences.length/10),writing=Math.min(1,writingDone||(log.output?1:0));
 const grammarDone=courseTests.filter(a=>a.skill==='grammar').length,grammarGoal=state.config.learningTrack==='ielts'?0:1;
 const completion=Math.round((Math.min(grammarGoal,grammarDone)+wordsDone+reviewDone+listening+Math.min(1,readingDone)+Math.min(1,speakingDone)+writing)/(4+grammarGoal+Number(newGoal>0)+Number(reviewGoal>0))*100);
 return {newGoal,reviewGoal,seen,newDone:log.new.length,reviewDone:log.review.length,sentenceDone:log.sentences.length,seconds:log.seconds,readingDone,listeningDone,speakingDone,writingDone,grammarDone,grammarGoal,completion,complete:(newGoal===0||log.new.length>=newGoal)&&(reviewGoal===0||log.review.length>=reviewGoal)&&listening>=1&&readingDone>=1&&speakingDone>=1&&writing>=1&&grammarDone>=grammarGoal&&log.seconds>=state.config.minutes*60};
}
export function queues(state,words,order,day=dayKey()){
 const log=dayLog(state,day);
 const newIds=order.filter(id=>!state.words[id]&&(state.config.startLevel==='全部'||words.get(id)?.level===state.config.startLevel));
 const learned=Object.keys(state.words).filter(id=>words.has(id)&&!log.review.includes(id));
 learned.sort((a,b)=>state.words[a].due.localeCompare(state.words[b].due)||(state.words[a].rating-state.words[b].rating));
 const due=learned.filter(id=>state.words[id].due<=day);
 return {new:newIds,review:learned,due};
}
export function normalizedAnswer(s){return s.toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}\s']/gu,' ').replace(/\s+/g,' ').trim();}
export function validateBackup(input,validIds){
 if(!input||input.version!==1||typeof input.words!=='object'||!input.days||Array.isArray(input.words))throw Error('不是词航学习备份文件');
 const out=freshState(),c=input.config??{};
 for(const [k,min,max] of [['newTarget',20,200],['reviewTarget',20,500],['minutes',60,480],['rate',.5,1.5]]){const v=Number(c[k]);if(Number.isFinite(v)&&v>=min&&v<=max)out.config[k]=v;}
 if(['normal','follow'].includes(c.readingMode))out.config.readingMode=c.readingMode;
 if(['natural','warm','expressive'].includes(c.speechStyle))out.config.speechStyle=c.speechStyle;
 if(['cefr','ielts'].includes(c.learningTrack))out.config.learningTrack=c.learningTrack;
 for(const k of ['voiceURI','targetBand'])if(typeof c[k]==='string')out.config[k]=c[k].slice(0,200);
 if(['en-US','en-GB'].includes(c.accent))out.config.accent=c.accent;
 if(['全部','基础','核心','进阶','拓展','专题补充'].includes(c.startLevel))out.config.startLevel=c.startLevel;
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(new Date(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 if(date(c.examDate))out.config.examDate=c.examDate;
 if(typeof c.adaptive==='boolean')out.config.adaptive=c.adaptive;if(['academic','general'].includes(c.testType))out.config.testType=c.testType;
 for(const [id,w] of Object.entries(input.words))if(validIds.has(id)&&w&&[0,1,2,3].includes(w.rating)&&Number.isInteger(w.stage)&&w.stage>=0&&w.stage<=5&&date(w.due)&&date(w.first)&&date(w.last))out.words[id]={rating:w.rating,stage:w.stage,due:w.due,first:w.first,last:w.last,reps:Math.max(1,Math.min(100000,Number(w.reps)||1))};
 for(const [day,d] of Object.entries(input.days)){if(!date(day)||!d)continue;const a=dayLog(out,day);for(const key of ['new','review'])a[key]=[...new Set((Array.isArray(d[key])?d[key]:[]).filter(id=>validIds.has(id)))];a.sentences=[...new Set((Array.isArray(d.sentences)?d.sentences:[]).filter(id=>validIds.has(id)))];a.seconds=Math.min(86400,Math.max(0,Number(d.seconds)||0));a.output=!!d.output;a.outputText=typeof d.outputText==='string'?d.outputText.slice(0,20000):'';a.blocks={};}
 for(const [id,n] of Object.entries(input.notes??{}))if(validIds.has(id)&&typeof n==='string')out.notes[id]=n.slice(0,5000);
 if(date(input.created))out.created=input.created;
 return restoreLearningBackup(out,input);
}
const VALID_IDS=new Set(Array.from({length:12000},(_,n)=>'V'+String(n+1).padStart(5,'0')));
const validDay=day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&!isNaN(new Date(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
export function validateOperation(event){
 if(!event||typeof event.id!=='string'||!/^[0-9a-f-]{36}$/i.test(event.id))throw Error('同步操作编号无效');
 const e={id:event.id,type:event.type,day:event.day};
 if(!validDay(e.day))throw Error('记录日期无效');
 if(e.type==='rate'){if(!VALID_IDS.has(event.wordId)||![0,1,2,3].includes(event.rating)||!['new','review'].includes(event.mode))throw Error('词汇记录无效');Object.assign(e,{wordId:event.wordId,rating:event.rating,mode:event.mode});}
 else if(e.type==='sentence'){if(!VALID_IDS.has(event.wordId))throw Error('句子记录无效');e.wordId=event.wordId;}
 else if(e.type==='time'){if(!Number.isFinite(event.seconds)||event.seconds<0||event.seconds>600)throw Error('计时记录无效');e.seconds=event.seconds;}
 else if(e.type==='note'){if(!VALID_IDS.has(event.wordId)||typeof event.text!=='string'||event.text.length>5000)throw Error('笔记无效');Object.assign(e,{wordId:event.wordId,text:event.text});}
 else if(e.type==='output'){if(typeof event.text!=='string'||event.text.length>20000)throw Error('表达练习过长');if(event.complete&&event.text.trim().split(/\s+/).length<80)throw Error('完成表达练习需要至少 80 词');Object.assign(e,{text:event.text,complete:!!event.complete});}
 else if(e.type==='config'){if(!event.config||typeof event.config!=='object')throw Error('计划设置无效');const cleaned=validateBackup({...freshState(),config:event.config},VALID_IDS);e.config={};for(const k of Object.keys(cleaned.config))if(Object.hasOwn(event.config,k)){if(cleaned.config[k]!==event.config[k])throw Error('计划设置超出范围');e.config[k]=cleaned.config[k];}}
 else if(e.type==='import'){e.state=validateBackup(event.state,VALID_IDS);}
 else if(!validateLearningEvent(event,e))throw Error('未知同步操作');
 if(e.type==='restore')e.state=validateBackup(event.state,VALID_IDS);
 return e;
}
export function mergeState(target,source){
 for(const [id,w] of Object.entries(source.words)){const prior=target.words[id];if(!prior||w.last>prior.last)target.words[id]=w;else if(w.last===prior.last){target.words[id]={...prior,rating:Math.min(prior.rating,w.rating),stage:Math.min(prior.stage,w.stage),due:prior.due<w.due?prior.due:w.due,first:prior.first<w.first?prior.first:w.first,reps:Math.max(prior.reps,w.reps)};}}
 for(const [day,d] of Object.entries(source.days)){const log=dayLog(target,day);for(const k of ['new','review','sentences'])log[k]=[...new Set([...log[k],...d[k]])];log.seconds=Math.max(log.seconds,d.seconds);log.output=log.output||d.output;if(!log.outputText)log.outputText=d.outputText;}
 for(const [id,text] of Object.entries(source.notes))if(!target.notes[id])target.notes[id]=text;
 target.created=target.created<source.created?target.created:source.created;
 return mergeLearning(target,source);
}
export function applyOperation(state,e){
 if(e.type==='rate')rateWord(state,e.wordId,e.rating,e.mode,e.day);
 else if(e.type==='sentence'){const log=dayLog(state,e.day);if(!log.sentences.includes(e.wordId))log.sentences.push(e.wordId);}
 else if(e.type==='time')dayLog(state,e.day).seconds=Math.min(86400,dayLog(state,e.day).seconds+e.seconds);
 else if(e.type==='note')state.notes[e.wordId]=e.text;
 else if(e.type==='output'){const d=dayLog(state,e.day);d.outputText=e.text;d.output=d.output||e.complete;}
 else if(e.type==='config')state.config={...state.config,...e.config};
 else if(e.type==='import')mergeState(state,e.state);
 else if(e.type==='restore'){for(const key of Object.keys(state))delete state[key];Object.assign(state,e.state);}
 else applyLearningEvent(state,e);
 return state;
}
