export function quizDay(at=Date.now()){const time=typeof at==='number'?at:Date.parse(at);return new Date(time+8*3600000).toISOString().slice(0,10);}
export function quizAddDays(day,days){return new Date(Date.parse(day+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);}
export function reviewState(word){if(!word)return null;const pending=word.reviewPending??word.lastCorrect===false;return {...word,reviewPending:pending,reviewStage:word.reviewStage??0,due:word.due??(pending&&word.lastAt?quizAddDays(quizDay(word.lastAt),1):null),lastReviewDay:word.lastReviewDay??(word.lastAt?quizDay(word.lastAt):null)};}
export function applyWordReview(previous,answer,now){
 const day=quizDay(now),word=reviewState(previous)??{en:answer.en,correct:0,wrong:0,reviewPending:false,reviewStage:0};
 word[answer.correct?'correct':'wrong']=(word[answer.correct?'correct':'wrong']??0)+1;
 Object.assign(word,{en:answer.en,zh:answer.zh,lastAnswer:answer.answer,lastCorrect:answer.correct,lastAt:now});
 if(!answer.correct)Object.assign(word,{reviewPending:true,reviewStage:0,due:quizAddDays(day,1),lastReviewDay:day});
 else if(word.reviewPending&&day>(word.lastReviewDay??'')&&(!word.due||day>=word.due)){
  word.reviewStage++;word.lastReviewDay=day;word.reviewPending=word.reviewStage<3;word.due=word.reviewPending?quizAddDays(day,word.reviewStage===1?3:7):null;
 }
 return word;
}
export function reviewGroups(words,day=quizDay()){const rows=Object.values(words??{}).map(reviewState),order=(a,b)=>String(a.due).localeCompare(String(b.due))||String(a.en).localeCompare(String(b.en));return {due:rows.filter(w=>w.reviewPending&&w.due<=day).sort(order),upcoming:rows.filter(w=>w.reviewPending&&w.due>day).sort(order),completed:rows.filter(w=>!w.reviewPending&&w.wrong>0)};}
export function quizDailySummary(progress,day=quizDay()){
 const days=progress?.days??{},today=days[day]??{total:0,correct:0,rounds:0};let streak=0,cursor=days[day]?.total?day:quizAddDays(day,-1);
 while(days[cursor]?.total){streak++;cursor=quizAddDays(cursor,-1);}
 const pending=Object.values(progress?.words??{}).map(reviewState).filter(w=>w.reviewPending);
 return {...today,day,accuracy:today.total?Math.round(today.correct/today.total*100):null,checkedIn:today.total>0,streak,studyDays:Object.values(days).filter(row=>row.total>0).length,pending:pending.length,due:pending.filter(w=>w.due&&w.due<=day).length};
}
