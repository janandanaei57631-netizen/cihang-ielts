export function activityByDay(state){
 const rows=new Map();
 const row=day=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(day??''))return null;if(!rows.has(day))rows.set(day,{day,new:[],review:[],sentences:[],output:false,seconds:0,courseTests:0,expressions:0,practiceTests:0});return rows.get(day);};
 for(const [day,log] of Object.entries(state.days??{}))Object.assign(row(day)??{},log);
 for(const attempt of Object.values(state.curriculum?.attempts??{})){const r=row(attempt.day);if(r)r.courseTests++;}
 for(const output of Object.values(state.curriculum?.outputs??{}))for(const value of Object.values(output)){const r=row(value.day);if(r&&value.completed)r.expressions++;}
 for(const attempt of Object.values(state.attempts??{})){const r=row(attempt.day);if(r)r.practiceTests++;}
 for(const collection of [state.writing??{},state.speaking??{}])for(const value of Object.values(collection)){if(value.text!==undefined&&!value.text.trim())continue;const r=row(value.day);if(r)r.expressions++;}
 return [...rows.values()].filter(r=>r.seconds>0||r.new.length||r.review.length||r.sentences.length||r.output||r.courseTests||r.expressions||r.practiceTests).sort((a,b)=>b.day.localeCompare(a.day));
}
