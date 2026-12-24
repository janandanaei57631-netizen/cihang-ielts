import {courseProgress} from './curriculum-engine.js';

export const LESSON_STEPS = [
 {id:'vocabulary',label:'学词汇',how:'先听读本课 10 个词，理解例句，再遮住释义回忆，最后做词义测验。'},
 {id:'grammar',label:'学语法',how:'读懂两组语法说明，朗读示例并自己造句，再做语法测验。'},
 {id:'listening',label:'练听力',how:'先播放完整材料，独立作答；提交后核对原文，重听没有听清的地方。'},
 {id:'reading',label:'练阅读',how:'先读文章抓住大意，再找答案的原文依据；提交后核对解析。'},
 {id:'speaking',label:'练口语',how:'先列要点，完整说一遍；写下表达稿，回听或朗读后逐项自检。'},
 {id:'writing',label:'练写作',how:'先写自己的英文草稿，检查结构和表达，再完成本课自检。'}
];
export function lessonSteps(state,unitId){
 const progress=courseProgress(state);
 const unit=progress.levels.flatMap(l=>l.units).find(u=>u.id===unitId);
 return LESSON_STEPS.map(step=>({...step,done:step.id==='speaking'||step.id==='writing'?!!unit?.outputs?.[step.id]:!!unit?.passed?.[step.id]}));
}
export function guidedRoute(state,bank){
 const progress=courseProgress(state);
 const levels=progress.levels.filter(l=>!l.skipped);
 const units=levels.flatMap(l=>l.units.map(u=>({...u,level:l.id})));
 const active=units.find(u=>u.unlocked&&!u.complete)??units.filter(u=>u.unlocked).at(-1);
 const unit=bank.levels.flatMap(l=>l.units).find(u=>u.id===active?.id);
 const steps=lessonSteps(state,active?.id);
 const next=steps.find(s=>!s.done)??steps[0];
 const hasWork=Object.keys(state.curriculum?.attempts??{}).length>0||Object.keys(state.curriculum?.drafts??{}).length>0||Object.keys(state.curriculum?.outputs??{}).length>0;
 return {unit,unitId:active?.id,level:active?.level??progress.startLevel,steps,next,done:steps.filter(s=>s.done).length,total:steps.length,completedUnits:units.filter(u=>u.complete).length,totalUnits:units.length,complete:units.length>0&&units.every(u=>u.complete),first:!hasWork&&!state.curriculum?.placement};
}
