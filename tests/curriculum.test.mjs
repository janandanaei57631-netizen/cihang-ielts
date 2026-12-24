import test from 'node:test';
import assert from 'node:assert/strict';
import {COURSE_KEYS,PLACEMENT_KEYS,LEVELS} from '../public/curriculum-key.js';
import {ensureCurriculum,validateCurriculumEvent,applyCurriculumEvent,restoreCurriculum,mergeCurriculum,courseProgress,canAttempt,recommendCourse} from '../public/curriculum-engine.js';

const skills=['vocabulary','grammar','reading','listening'];
const units=Object.entries(COURSE_KEYS).sort(([,a],[,b])=>LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level)||a.order-b.order);
const first=units[0][0],second=units[1][0];
const event=(type,fields={},day='2026-10-09')=>{const e={};validateCurriculumEvent({id:crypto.randomUUID(),type,day,...fields},e);return e;};
const answers=(unitId,skill)=>Object.fromEntries(COURSE_KEYS[unitId][skill].map(q=>[q.id,q.answer]));
const output=(unitId,skill)=>({unitId,skill,text:Array(COURSE_KEYS[unitId][skill].minWords).fill('practice').join(' '),checks:Array(COURSE_KEYS[unitId][skill].rubricCount).fill(true)});
const complete=(s,unitId)=>{for(const skill of skills)applyCurriculumEvent(s,event('courseTest',{unitId,skill,answers:answers(unitId,skill)}));for(const skill of ['speaking','writing'])applyCurriculumEvent(s,event('courseOutput',output(unitId,skill)));};
const placementAnswers=(through='C2')=>Object.fromEntries(Object.entries(PLACEMENT_KEYS).filter(([,q])=>LEVELS.indexOf(q.level)<=LEVELS.indexOf(through)).map(([id,q])=>[id,q.answer]));

test('The full route is locked in order and free preview drafts cannot unlock it',()=>{
  const s={};ensureCurriculum(s);assert.equal(canAttempt(s,first),true);assert.equal(canAttempt(s,second),false);
  applyCurriculumEvent(s,event('courseDraft',{unitId:second,skill:'reading',answers:answers(second,'reading')}));
  assert.equal(canAttempt(s,second),false);assert.throws(()=>applyCurriculumEvent(s,event('courseTest',{unitId:second,skill:'reading',answers:answers(second,'reading')})),/前一单元/);
  for(const skill of skills)applyCurriculumEvent(s,event('courseTest',{unitId:first,skill,answers:answers(first,skill)}));
  assert.equal(canAttempt(s,second),false);
  applyCurriculumEvent(s,event('courseOutput',output(first,'speaking')));assert.equal(canAttempt(s,second),false);
  applyCurriculumEvent(s,event('courseOutput',output(first,'writing')));assert.equal(canAttempt(s,second),true);
  assert.equal(courseProgress(s).levels[0].done,1);assert.equal(courseProgress(s).skills.speaking.practiceOnly,true);
});

test('Server-side grading ignores forged scores, missing answers and assisted attempts',()=>{
  const s={};ensureCurriculum(s);const blank=event('courseTest',{unitId:first,skill:'grammar',answers:{},correct:999,passed:true,score:100});
  assert.equal(blank.correct,0);assert.equal(blank.passed,false);applyCurriculumEvent(s,{...blank,passed:true,correct:999,score:100});
  assert.equal(s.curriculum.passes[first],undefined);
  const assisted=event('courseTest',{unitId:first,skill:'grammar',answers:answers(first,'grammar'),assisted:true});
  assert.equal(assisted.score,100);assert.equal(assisted.passed,false);applyCurriculumEvent(s,assisted);assert.equal(s.curriculum.passes[first],undefined);
  const q=COURSE_KEYS[first].grammar[0];assert.throws(()=>event('courseTest',{unitId:first,skill:'grammar',answers:{[q.id]:q.choicesCount}}),/选项/);
  const proof=event('courseTest',{unitId:first,skill:'grammar',answers:answers(first,'grammar')});applyCurriculumEvent(s,proof);applyCurriculumEvent(s,proof);
  assert.equal(Object.keys(s.curriculum.attempts).length,3);assert.equal(s.curriculum.passes[first].grammar.passed,true);
});

test('Exactly eighty percent is the app threshold and a later failed retry preserves the pass proof',()=>{
  const s={};ensureCurriculum(s);const qs=COURSE_KEYS[first].vocabulary,correctAnswers=answers(first,'vocabulary');
  const minimum=Math.ceil(qs.length*.8);const atThreshold=Object.fromEntries(qs.slice(0,minimum).map(q=>[q.id,q.answer]));
  const tooLow=Object.fromEntries(qs.slice(0,minimum-1).map(q=>[q.id,q.answer]));
  assert.equal(event('courseTest',{unitId:first,skill:'vocabulary',answers:atThreshold}).passed,true);
  assert.equal(event('courseTest',{unitId:first,skill:'vocabulary',answers:tooLow}).passed,false);
  applyCurriculumEvent(s,event('courseTest',{unitId:first,skill:'vocabulary',answers:correctAnswers}));
  applyCurriculumEvent(s,event('courseTest',{unitId:first,skill:'vocabulary',answers:{}}));assert.equal(courseProgress(s).levels[0].units[0].passed.vocabulary,true);
});

test('Placement only recommends consecutively passed levels and uses the weakest objective skill',()=>{
  const s={};ensureCurriculum(s);const a=placementAnswers('C2');
  const gap=Object.entries(PLACEMENT_KEYS).find(([,q])=>q.level==='A2'&&q.skill==='listening');delete a[gap[0]];
  applyCurriculumEvent(s,event('placement',{answers:a,recommendedLevel:'C2'}));assert.equal(s.curriculum.placement.recommendedLevel,'A1');
  assert.equal(s.curriculum.placement.skills.reading.recommendedLevel,'C2');assert.equal(s.curriculum.placement.skills.listening.recommendedLevel,'A1');
  assert.throws(()=>applyCurriculumEvent(s,event('courseStart',{level:'C2'})),/定位/);
  applyCurriculumEvent(s,event('placement',{answers:placementAnswers('B1')}));assert.equal(s.curriculum.placement.recommendedLevel,'B1');
  applyCurriculumEvent(s,event('courseStart',{level:'B1'}));assert.equal(courseProgress(s).startLevel,'B1');
  const b1=units.find(([,q])=>q.level==='B1')[0];assert.equal(canAttempt(s,b1),true);assert.equal(courseProgress(s).levels[0].skipped,true);
  applyCurriculumEvent(s,event('placement',{answers:{}}));const restored=restoreCurriculum({},s);assert.equal(courseProgress(restored).startLevel,'B1');
  assert.equal(restored.curriculum.placement.recommendedLevel,'A1');
});

test('Each complete level unlocks the next, while the dictionary route starts without placement',()=>{
  const s={};ensureCurriculum(s);const a1=units.filter(([,q])=>q.level==='A1'),a2=units.find(([,q])=>q.level==='A2')[0];
  for(const [id] of a1)complete(s,id);assert.equal(canAttempt(s,a2),true);assert.equal(courseProgress(s).unlockedLevel,'A2');
  assert.equal(recommendCourse(s,'reading').unitId,a2);assert.equal(recommendCourse(s,'reading').level,'A2');
});

test('Output completion requires enough English text and all checks, never claims a capability score',()=>{
  const s={};ensureCurriculum(s);assert.throws(()=>event('courseOutput',{...output(first,'writing'),text:'Too short.'}),/英文单词/);
  assert.throws(()=>event('courseOutput',{...output(first,'speaking'),checks:Array(COURSE_KEYS[first].speaking.rubricCount).fill(false)}),/自查/);
  const e=event('courseOutput',{...output(first,'speaking'),score:100,certifiedLevel:'C2'});applyCurriculumEvent(s,e);
  assert.equal(e.practiceOnly,true);assert.equal(e.score,undefined);assert.equal(e.certifiedLevel,undefined);assert.equal(e.clipId,undefined);
});

test('Cloud resume and backup imports preserve drafts and reconstruct only valid progression proofs',()=>{
  const s={};ensureCurriculum(s);complete(s,first);
  const q=COURSE_KEYS[second].reading[0],p=Object.entries(PLACEMENT_KEYS)[0];
  applyCurriculumEvent(s,event('courseDraft',{unitId:second,skill:'reading',answers:{[q.id]:q.answer}}));
  applyCurriculumEvent(s,event('courseDraft',{unitId:second,skill:'writing',text:'My unfinished paragraph.',checks:Array(COURSE_KEYS[second].writing.rubricCount).fill(false)}));
  applyCurriculumEvent(s,event('placementDraft',{answers:{[p[0]]:p[1].answer}}));
  const resumed=restoreCurriculum({},JSON.parse(JSON.stringify(s)));assert.equal(canAttempt(resumed,second),true);
  assert.deepEqual(resumed.curriculum.drafts[second+':reading'].answers,{[q.id]:q.answer});
  assert.equal(resumed.curriculum.drafts[second+':writing'].text,'My unfinished paragraph.');assert.deepEqual(resumed.curriculum.placementDraft.answers,{[p[0]]:p[1].answer});
  const forged={curriculum:{startLevel:'C2',passes:{[second]:{grammar:{...event('courseTest',{unitId:second,skill:'grammar',answers:{}}),passed:true,score:100}}},outputs:{},attempts:{}}};
  const safe=restoreCurriculum({},forged);assert.equal(courseProgress(safe).startLevel,'A1');assert.equal(canAttempt(safe,second),false);assert.equal(safe.curriculum.passes[second],undefined);
  const invalidOutput=event('courseOutput',output(second,'writing'));forged.curriculum.outputs[second]={writing:invalidOutput};assert.equal(restoreCurriculum({},forged).curriculum.outputs[second],undefined);
  const priorOnly=structuredClone(s);priorOnly.curriculum.attempts={};const reconstructed=restoreCurriculum({},priorOnly);assert.equal(canAttempt(reconstructed,second),true);
  const newDevice={};ensureCurriculum(newDevice);mergeCurriculum(newDevice,s);assert.equal(canAttempt(newDevice,second),true);assert.equal(newDevice.curriculum.drafts[second+':writing'].text,'My unfinished paragraph.');
  applyCurriculumEvent(newDevice,event('placement',{answers:placementAnswers('A1')}));assert.equal(newDevice.curriculum.placementDraft,null);
});

test('Selecting A1 again starts foundation review without deleting earned higher-level proofs',()=>{
  const s={words:{V00001:{rating:3}}};ensureCurriculum(s);
  applyCurriculumEvent(s,event('placement',{answers:placementAnswers('B1')}));
  applyCurriculumEvent(s,event('courseStart',{level:'B1'}));
  const unitId=units.find(([,q])=>q.level==='B1')[0];complete(s,unitId);
  applyCurriculumEvent(s,event('courseStart',{level:'A1'}));
  assert.equal(courseProgress(s).startLevel,'A1');assert.equal(canAttempt(s,first),true);
  assert.equal(courseProgress(s).levels.find(l=>l.id==='B1').units.find(u=>u.id===unitId).complete,true);
  assert.equal(s.words.V00001.rating,3);
  const restored=restoreCurriculum({},s);assert.equal(courseProgress(restored).startLevel,'A1');
  assert.equal(courseProgress(restored).levels.find(l=>l.id==='B1').units.find(u=>u.id===unitId).complete,true);
});

test('The capped attempt log keeps durable pass evidence for cloud restore',()=>{
  const state={};ensureCurriculum(state);complete(state,first);
  for(let n=0;n<1002;n++)applyCurriculumEvent(state,event('courseTest',{unitId:first,skill:'grammar',answers:{}},'2026-10-10'));
  assert.equal(Object.keys(state.curriculum.attempts).length,1000);
  const copy=restoreCurriculum({},state);assert.equal(canAttempt(copy,second),true);
  assert.equal(courseProgress(copy).levels[0].units[0].complete,true);
});

test('Assisted listening drafts keep their flag across backup and a deliberate new round clears it',()=>{const s={};ensureCurriculum(s);const qs=COURSE_KEYS[first].listening;applyCurriculumEvent(s,event('courseDraft',{unitId:first,skill:'listening',answers:{[qs[0].id]:qs[0].answer},assisted:true}));const copy=restoreCurriculum({},s);assert.equal(copy.curriculum.drafts[first+':listening'].assisted,true);applyCurriculumEvent(copy,event('courseDraft',{unitId:first,skill:'listening',answers:{},assisted:false}));assert.equal(copy.curriculum.drafts[first+':listening'].assisted,false);assert.deepEqual(copy.curriculum.drafts[first+':listening'].answers,{});});
