import { COURSE_KEYS, PLACEMENT_KEYS, LEVELS } from './curriculum-key.js';

export const COURSE_SKILLS = ['vocabulary', 'grammar', 'reading', 'listening', 'speaking', 'writing'];
const OBJECTIVE_SKILLS = COURSE_SKILLS.slice(0, 4);
const OUTPUT_SKILLS = COURSE_SKILLS.slice(4);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ownObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const validDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const levelIndex = level => LEVELS.indexOf(level);
const orderedUnits = Object.entries(COURSE_KEYS).sort(([idA, a], [idB, b]) => levelIndex(a.level) - levelIndex(b.level) || a.order - b.order || idA.localeCompare(idB));
const wordCount = text => text.match(/\b[A-Za-z]+(?:['’-][A-Za-z]+)*\b/g)?.length ?? 0;
const emptyCurriculum = () => ({attempts:{}, passes:{}, drafts:{}, outputs:{}, placement:null, placementCeilingProof:null, placementDraft:null, startLevel:'A1', seen:{}});

export function ensureCurriculum(s) {
  if (!ownObject(s.curriculum)) s.curriculum = emptyCurriculum();
  const c = s.curriculum;
  for (const name of ['attempts','passes','drafts','outputs','seen']) if (!ownObject(c[name])) c[name] = {};
  if (!LEVELS.includes(c.startLevel)) c.startLevel = 'A1';
  if (!Object.hasOwn(c, 'placement')) c.placement = null;
  if (!Object.hasOwn(c, 'placementCeilingProof')) c.placementCeilingProof = null;
  if (!Object.hasOwn(c, 'placementDraft')) c.placementDraft = null;
  return c;
}
function keyFor(unitId, skill) {
  if (typeof unitId !== 'string' || !Object.hasOwn(COURSE_KEYS, unitId) || !COURSE_SKILLS.includes(skill)) throw Error('课程或技能无效');
  return COURSE_KEYS[unitId][skill];
}
function answerMap(raw, questions) {
  if (!ownObject(raw)) throw Error('课程答案无效');
  const allowed = new Map(questions.map(q => [q.id, q]));
  const out = {};
  for (const [id, value] of Object.entries(raw)) {
    const q = allowed.get(id);
    if (!q || !Number.isInteger(value) || value < 0 || value >= q.choicesCount) throw Error('课程选项无效');
    out[id] = value;
  }
  return out;
}
function checksFor(raw, count, required) {
  if (!Array.isArray(raw) || raw.length !== count || raw.some(v => typeof v !== 'boolean')) throw Error('课程自查项目无效');
  if (required && raw.some(v => !v)) throw Error('请完成全部任务自查项目');
  return [...raw];
}
function baseEvent(raw, e) {
  if (typeof raw.id !== 'string' || !UUID.test(raw.id) || !validDay(raw.day)) throw Error('课程记录编号或日期无效');
  Object.assign(e, {id:raw.id, day:raw.day, type:raw.type});
}
export function validateCurriculumEvent(raw, e) {
  const supported = ['courseTest','courseDraft','courseOutput','placement','placementDraft','courseStart'];
  if (!supported.includes(raw?.type)) return false;
  baseEvent(raw, e);
  if (raw.type === 'courseStart') {
    if (!LEVELS.includes(raw.level)) throw Error('课程起始等级无效');
    e.level = raw.level;
  } else if (raw.type === 'placement' || raw.type === 'placementDraft') {
    const questions = Object.entries(PLACEMENT_KEYS).map(([id, q]) => ({...q, id}));
    e.answers = answerMap(raw.answers, questions);
  } else {
    const key = keyFor(raw.unitId, raw.skill);
    Object.assign(e, {unitId:raw.unitId, skill:raw.skill});
    if (raw.type === 'courseTest') {
      if (!OBJECTIVE_SKILLS.includes(raw.skill)) throw Error('该任务需要表达练习，不能用客观题成绩代替');
      if (raw.assisted !== undefined && typeof raw.assisted !== 'boolean') throw Error('辅助练习标记无效');
      e.answers = answerMap(raw.answers, key);
      e.assisted = raw.assisted === true;
      e.correct = key.filter(q => e.answers[q.id] === q.answer).length;
      e.total = key.length;
      e.score = e.total ? Math.round(e.correct / e.total * 100) : 0;
      e.passed = e.total > 0 && e.correct / e.total >= .8 && !e.assisted;
    } else if (OBJECTIVE_SKILLS.includes(raw.skill)) {
      if (raw.type === 'courseOutput') throw Error('该任务需要客观题答案');
      e.answers = answerMap(raw.answers ?? {}, key);
      if(raw.assisted!==undefined&&typeof raw.assisted!=='boolean')throw Error('辅助练习标记无效');e.assisted=raw.assisted===true;
    } else {
      if (typeof raw.text !== 'string' || raw.text.length > 20000) throw Error('表达稿无效或过长');
      e.text = raw.text;
      e.checks = checksFor(raw.checks ?? Array(key.rubricCount).fill(false), key.rubricCount, raw.type === 'courseOutput');
      if (raw.type === 'courseOutput' && wordCount(e.text) < key.minWords) throw Error('完成该表达任务至少需要 ' + key.minWords + ' 个英文单词');
      if (raw.clipId !== undefined && (typeof raw.clipId !== 'string' || !UUID.test(raw.clipId))) throw Error('录音编号无效');
      if (raw.clipId) e.clipId = raw.clipId;
      if (raw.type === 'courseOutput') Object.assign(e, {completed:true, practiceOnly:true, wordCount:wordCount(e.text)});
    }
  }
  return true;
}
function cleanEvent(raw) {
  const e = {};
  if (!validateCurriculumEvent(raw, e)) throw Error('未知课程记录');
  return e;
}
function safeEvent(raw, expectedType) {
  try { const e = cleanEvent(raw); return !expectedType || e.type === expectedType ? e : null; } catch { return null; }
}
function placementResult(raw) {
  const e = safeEvent(raw, 'placement');
  if (!e) return null;
  const skills = {};
  for (const skill of OBJECTIVE_SKILLS) {
    let continuous = true, recommendedLevel = 'A1';
    const levels = LEVELS.map(level => {
      const questions = Object.entries(PLACEMENT_KEYS).filter(([, q]) => q.skill === skill && q.level === level);
      const correct = questions.filter(([id, q]) => e.answers[id] === q.answer).length;
      const passed = questions.length > 0 && correct / questions.length >= .75;
      if (continuous && passed) recommendedLevel = level;
      else continuous = false;
      return {level, correct, total:questions.length, passed};
    });
    skills[skill] = {recommendedLevel, levels};
  }
  const recommendedLevel = LEVELS[Math.min(...OBJECTIVE_SKILLS.map(skill => levelIndex(skills[skill].recommendedLevel)))];
  return {...e, recommendedLevel, skills, sampleOnly:true};
}
function placementCeiling(c) {
  return Math.max(0, ...[c.placement, c.placementCeilingProof].map(p => levelIndex(placementResult(p)?.recommendedLevel ?? 'A1')));
}
function proofPassed(raw, unitId, skill) {
  const e = safeEvent(raw, 'courseTest');
  return !!e && e.unitId === unitId && e.skill === skill && e.passed;
}
function outputCompleted(raw, unitId, skill) {
  const e = safeEvent(raw, 'courseOutput');
  return !!e && e.unitId === unitId && e.skill === skill;
}
export function courseProgress(s) {
  const c = ensureCurriculum(s);
  // Every progress flag comes from an answer or output proof, never a backup's score flag.
  const startLevel = LEVELS[Math.min(levelIndex(c.startLevel), placementCeiling(c))];
  const startIndex = levelIndex(startLevel);
  let chainComplete = true;
  const levels = LEVELS.map((level, index) => {
    const skipped = index < startIndex;
    const units = orderedUnits.filter(([, key]) => key.level === level).map(([id]) => {
      const passed = Object.fromEntries(OBJECTIVE_SKILLS.map(skill => [skill, proofPassed(c.passes[id]?.[skill], id, skill)]));
      const outputs = Object.fromEntries(OUTPUT_SKILLS.map(skill => [skill, outputCompleted(c.outputs[id]?.[skill], id, skill)]));
      const complete = Object.values(passed).every(Boolean) && Object.values(outputs).every(Boolean);
      const unlocked = skipped || chainComplete;
      if (!skipped) chainComplete = chainComplete && complete;
      return {id, unlocked, complete, skipped, passed, outputs};
    });
    return {id:level, unlocked:units.some(u => u.unlocked), skipped, done:units.filter(u => u.complete).length, total:units.length, units};
  });
  const unlockedLevel = levels.filter(l => l.unlocked && !l.skipped).at(-1)?.id ?? startLevel;
  const skills = {};
  for (const skill of COURSE_SKILLS) {
    const relevant = levels.filter(l => !l.skipped), unitRows = relevant.flatMap(l => l.units);
    const done = unitRows.filter(u => OBJECTIVE_SKILLS.includes(skill) ? u.passed[skill] : u.outputs[skill]).length;
    let level = startLevel;
    for (const l of relevant) if (l.units.some(u => OBJECTIVE_SKILLS.includes(skill) ? u.passed[skill] : u.outputs[skill])) level = l.id;
    skills[skill] = {level, done, total:unitRows.length, practiceOnly:OUTPUT_SKILLS.includes(skill)};
  }
  return {startLevel, unlockedLevel, levels, skills};
}
export function canAttempt(s, unitId) {
  return courseProgress(s).levels.some(l => l.units.some(u => u.id === unitId && u.unlocked));
}
export function recommendCourse(s, skill) {
  if (skill && !COURSE_SKILLS.includes(skill)) throw Error('课程技能无效');
  const p = courseProgress(s), active = p.levels.filter(l => !l.skipped);
  for (const l of active) for (const u of l.units) if (u.unlocked && !u.complete) {
    const wanted = skill ? [skill] : COURSE_SKILLS;
    const missing = wanted.find(k => OBJECTIVE_SKILLS.includes(k) ? !u.passed[k] : !u.outputs[k]);
    if (missing) return {unitId:u.id, level:l.id, skill:missing, kind:OBJECTIVE_SKILLS.includes(missing)?'test':'output', complete:false};
  }
  const current = active.find(l => l.id === p.unlockedLevel) ?? active[0];
  const unit = current?.units.filter(u => u.unlocked).at(-1) ?? current?.units[0];
  return {unitId:unit?.id ?? null, level:current?.id ?? p.startLevel, skill:skill ?? 'vocabulary', kind:'review', complete:active.every(l => l.done === l.total)};
}
function trimMap(map, max) {
  const keys = Object.keys(map);
  if (keys.length > max) keys.sort((a,b) => (map[a].day ?? '').localeCompare(map[b].day ?? '')).slice(0, keys.length-max).forEach(id => delete map[id]);
}
export function applyCurriculumEvent(s, raw) {
  if (!['courseTest','courseDraft','courseOutput','placement','placementDraft','courseStart'].includes(raw?.type)) return false;
  const e = cleanEvent(raw), c = ensureCurriculum(s);
  if (Object.hasOwn(c.seen, e.id)) return true;
  if ((e.type === 'courseTest' || e.type === 'courseOutput') && !canAttempt(s, e.unitId)) throw Error('请先完成前一单元，再提交本单元闯关记录');
  if (e.type === 'courseStart') {
    if (levelIndex(e.level) > placementCeiling(c)) throw Error('起始等级超出有效定位建议；可先完成水平定位');
    c.startLevel = e.level;
  } else if (e.type === 'placement') {
    const result = placementResult(e);
    c.placement = result;
    const prior = placementResult(c.placementCeilingProof);
    if (!prior || levelIndex(result.recommendedLevel) >= levelIndex(prior.recommendedLevel)) c.placementCeilingProof = e;
    c.placementDraft = null;
  } else if (e.type === 'placementDraft') {
    c.placementDraft = e;
  } else if (e.type === 'courseDraft') {
    c.drafts[e.unitId + ':' + e.skill] = e;
  } else if (e.type === 'courseTest') {
    c.attempts[e.id] = e;
    if (e.passed) (c.passes[e.unitId] ??= {})[e.skill] = e;
    delete c.drafts[e.unitId + ':' + e.skill];
    trimMap(c.attempts, 1000);
  } else if (e.type === 'courseOutput') {
    (c.outputs[e.unitId] ??= {})[e.skill] = e;
    delete c.drafts[e.unitId + ':' + e.skill];
  }
  c.seen[e.id] = {day:e.day};
  trimMap(c.seen, 2000);
  return true;
}
function restoreProofs(out, input) {
  const c = ensureCurriculum(out), source = ownObject(input) ? input : {};
  const placement = placementResult(source.placement), ceiling = placementResult(source.placementCeilingProof);
  if (placement) c.placement = placement;
  if (ceiling && (!placement || levelIndex(ceiling.recommendedLevel) >= levelIndex(placement.recommendedLevel))) c.placementCeilingProof = ceiling;
  else if (placement) c.placementCeilingProof = placement;
  const desiredStartLevel = LEVELS.includes(source.startLevel) && levelIndex(source.startLevel) <= placementCeiling(c) ? source.startLevel : 'A1';
  // A learner may select A1 again after earning valid higher-level proofs. Replay with
  // their proven placement ceiling, then return to the selected foundation route.
  c.startLevel = LEVELS[placementCeiling(c)];
  const candidates = new Map();
  const add = raw => { const e = safeEvent(raw); if (e && ['courseTest','courseOutput'].includes(e.type) && !candidates.has(e.id)) candidates.set(e.id, e); };
  for (const [id, raw] of Object.entries(ownObject(source.attempts) ? source.attempts : {}).sort(([,a],[,b]) => String(a?.day ?? '').localeCompare(String(b?.day ?? ''))).slice(-1000)) add({...raw, id});
  for (const [unitId] of orderedUnits) {
    for (const skill of OBJECTIVE_SKILLS) { const e = source.passes?.[unitId]?.[skill]; if (e?.unitId === unitId && e?.skill === skill) add(e); }
    for (const skill of OUTPUT_SKILLS) { const e = source.outputs?.[unitId]?.[skill]; if (e?.unitId === unitId && e?.skill === skill) add(e); }
  }
  const pending = [...candidates.values()].sort((a,b) => a.day.localeCompare(b.day));
  // Replaying in dependency rounds lets retained pass proofs restore a valid route even
  // when older successful attempts have left the capped history. Orphaned proofs stay locked.
  for (let round=0; round<=orderedUnits.length && pending.length; round++) {
    let advanced = false;
    for (let i=0; i<pending.length;) {
      const e = pending[i];
      if (canAttempt(out, e.unitId)) { applyCurriculumEvent(out, e); pending.splice(i,1); advanced=true; }
      else i++;
    }
    if (!advanced) break;
  }
  c.startLevel = desiredStartLevel;
  for (const [unitId] of orderedUnits) for (const skill of COURSE_SKILLS) {
    const e = safeEvent(source.drafts?.[unitId + ':' + skill], 'courseDraft');
    if (e && e.unitId === unitId && e.skill === skill) c.drafts[unitId + ':' + skill] = e;
  }
  const draft = safeEvent(source.placementDraft, 'placementDraft');
  if (draft) c.placementDraft = draft;
  for (const [id, value] of Object.entries(ownObject(source.seen) ? source.seen : {})) if (UUID.test(id) && validDay(value?.day)) c.seen[id] = {day:value.day};
  for (const e of [placement, ceiling, draft, ...Object.values(c.drafts)].filter(Boolean)) c.seen[e.id] = {day:e.day};
  trimMap(c.seen, 2000);
  return out;
}
export function restoreCurriculum(out, input) {
  out.curriculum = emptyCurriculum();
  return restoreProofs(out, input?.curriculum);
}
export function mergeCurriculum(target, source) {
  const a = ensureCurriculum(target), safeSource = restoreCurriculum({}, source).curriculum;
  const placements = [safeSource.placement, a.placement].map(placementResult).filter(Boolean).sort((x,y) => x.day.localeCompare(y.day));
  const ceilings = [a.placementCeilingProof, a.placement, safeSource.placementCeilingProof, safeSource.placement].map(placementResult).filter(Boolean).sort((x,y) => levelIndex(x.recommendedLevel)-levelIndex(y.recommendedLevel));
  const merged = {...a, attempts:{...safeSource.attempts,...a.attempts}, passes:{}, outputs:{}, drafts:{...a.drafts}, placement:placements.at(-1) ?? null, placementCeilingProof:ceilings.at(-1) ?? null, startLevel:a.placement || Object.keys(a.seen).length || Object.keys(a.attempts).length ? a.startLevel : safeSource.startLevel};
  for (const name of ['passes','outputs']) for (const unitId of new Set([...Object.keys(a[name]),...Object.keys(safeSource[name])])) {
    merged[name][unitId] = {...safeSource[name][unitId], ...a[name][unitId]};
    for (const [skill, e] of Object.entries(safeSource[name][unitId] ?? {})) if (!a[name][unitId]?.[skill] || e.day > a[name][unitId][skill].day) merged[name][unitId][skill] = e;
  }
  for (const [id,draft] of Object.entries(safeSource.drafts)) if (!merged.drafts[id] || draft.day > merged.drafts[id].day) merged.drafts[id] = draft;
  if (safeSource.placementDraft && (!a.placementDraft || safeSource.placementDraft.day > a.placementDraft.day)) merged.placementDraft = safeSource.placementDraft;
  const combined = restoreCurriculum({}, {curriculum:merged}).curriculum;
  combined.seen = {...safeSource.seen,...a.seen,...combined.seen};
  trimMap(combined.seen,2000);
  target.curriculum = combined;
  return target;
}
