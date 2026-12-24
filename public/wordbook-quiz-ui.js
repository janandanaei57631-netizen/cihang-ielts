import {createWordbookQuestions,gradeQuizAnswer,normalizeQuizAnswer,clozePrompt} from './wordbook-quiz.js';
import {createQuizDraftStore} from './quiz-draft.js';
import {createQuizSessionSync} from './quiz-session-sync.js';
import {quizDailySummary,reviewState,quizDay,reviewGroups} from './quiz-review.js';
import {quizStatisticsHTML} from './quiz-statistics.js';
import {loadLookupStudy,cachedLookupStudy} from './lookup-study.js';
import {viewFromSession} from './quiz-session.js';

export function createWordbookQuizUI(ctx){
 const e=ctx.esc;let storage;try{storage=ctx.storage??ctx.main.ownerDocument.defaultView?.localStorage;}catch{}
 const draftStore=createQuizDraftStore({getAccountKey:ctx.getAccountKey,storage});
 let draftAccount,restored=false,persistTimer=null,storageFailed=false,draftStatus='正在检查未完成测验…',cloudDraftLoading=false;
 function restoreDraft(){const account=ctx.getAccountKey?.()??null;if(draftAccount===account)return;draftAccount=account;quiz=null;progress=null;const saved=sessionSync.restore();if(saved){quiz=viewFromSession(saved,account);mode=saved.settings?.mode??'spelling';scope=saved.settings?.scope??'all';limit=saved.settings?.limit??10;restored=true;}}
 function persistDraft(){clearTimeout(persistTimer);if(!quiz||draftAccount!==(ctx.getAccountKey?.()??null))return;sessionSync.updateView(quiz,{mode,scope,limit});storageFailed=sessionSync.getStatus().localError;}
 function captureInput(){const input=root()?.querySelector('#wb-quiz-answer');if(quiz&&input&&!quiz.feedback)quiz.input=input.value;}
 function renderDraftStatus(){const target=root()?.querySelector('#wb-quiz-draft-status');if(target)target.textContent=draftStatus;const start=root()?.querySelector('#wb-quiz-settings [type=submit]');if(start)start.disabled=cloudDraftLoading||!allWords().length;
  const choices=root()?.querySelector('#wb-quiz-draft-options');if(choices){const items=sessionSync.getAvailable().filter(s=>s.session_id!==quiz?.sessionId);const html=items.length?'<details><summary>其他未完成测验 · '+items.length+'</summary><select id="wb-quiz-other-session" aria-label="选择未完成测验">'+items.map(s=>'<option value="'+e(s.session_id)+'">'+e(new Date(s.activity_time).toLocaleString('zh-CN'))+' · 已答 '+s.answered+' / '+s.total+'</option>').join('')+'</select>'+button('继续这套','choose-draft')+'</details>':'';if(choices.dataset.content!==html){choices.innerHTML=html;choices.dataset.content=html;}}
 }
 function applyCloudDraft(draft){
  if(!draft||draftAccount!==(ctx.getAccountKey?.()??null))return;
  const incoming=viewFromSession(draft,draftAccount);if(!incoming)return;
  if(draft.closed&&!incoming.answers.length){quiz=null;if(ctx.isActive())drawSetup();return;}
  const previous=quiz&&JSON.stringify({at:quiz.at,answers:quiz.answers,input:quiz.input,feedback:quiz.feedback,attempt:quiz.attempt,saveState:quiz.saveState});
  if(quiz?.sessionId===incoming.sessionId){const saving=quiz.saveState==='saving';Object.assign(quiz,incoming);if(saving)quiz.saveState='saving';}else quiz=incoming;
  mode=draft.settings?.mode??mode;scope=draft.settings?.scope??scope;limit=draft.settings?.limit??limit;restored=true;
  if(!ctx.isActive()||!root())return;
  const current=JSON.stringify({at:quiz.at,answers:quiz.answers,input:quiz.input,feedback:quiz.feedback,attempt:quiz.attempt,saveState:quiz.saveState});
  if(previous===current){renderDraftStatus();return;}
  ctx.stopSpeech?.();if(quiz.attempt)drawResult();else drawQuestion();
 }
 const ownerWindow=ctx.main.ownerDocument.defaultView;ownerWindow?.addEventListener('beforeunload',event=>{captureInput();persistDraft();if(storageFailed&&quiz?.saveState!=='saved'){event.preventDefault();event.returnValue='';}});
 ctx.main.ownerDocument.addEventListener('visibilitychange',()=>{if(ctx.main.ownerDocument.visibilityState==='hidden'){captureInput();persistDraft();}});
 let progress=null,historyError='',quiz=null,mode='spelling',scope='all',limit=10,loadVersion=0;
 const sessionSync=createQuizSessionSync({getAccountKey:ctx.getAccountKey,storage,legacyStore:draftStore,request:ctx.request,ownerWindow,onChange:applyCloudDraft,beforeApply:()=>{captureInput();persistDraft();},onStatus:status=>{draftStatus=status.message;cloudDraftLoading=status.loading;storageFailed=status.localError;renderDraftStatus();}});
 const root=()=>ctx.main.querySelector('#reading-wordbook-quiz');
 const button=(label,action,extra='')=>'<button type="button" class="button" data-wb-quiz="'+action+'" '+extra+'>'+label+'</button>';
 const prepareWord=raw=>{const word=ctx.prepareWord(raw);if(word.context)return word;const example=cachedLookupStudy(word.en)?.examples?.find(example=>clozePrompt({...word,context:example.en}));return example?{...word,context:example.en}:word;};
 const allWords=()=>ctx.getWords().map(prepareWord);
 const poolForScope=()=>scope==='due'?dueWords():scope==='wrong'?wrongWords():scope==='filtered'?ctx.getFilteredWords().map(prepareWord):allWords();
 const wrongWords=()=>allWords().filter(w=>reviewState(progress?.words[normalizeQuizAnswer(w.en)])?.reviewPending);
 const dueWords=()=>wrongWords().filter(w=>{const record=reviewState(progress?.words[normalizeQuizAnswer(w.en)]);return record?.due&&record.due<=quizDay();}).sort((a,b)=>String(reviewState(progress.words[normalizeQuizAnswer(a.en)]).due).localeCompare(String(reviewState(progress.words[normalizeQuizAnswer(b.en)]).due)));
 function dailyPanel(){const availableKeys=new Set(allWords().map(w=>normalizeQuizAnswer(w.en)));const stats=quizDailySummary(progress),wrong=wrongWords(),due=dueWords(),groups=reviewGroups(Object.fromEntries(Object.entries(progress?.words??{}).filter(([key])=>availableKeys.has(key))));return '<section class="wb-daily" aria-label="收藏词每日学习统计"><h3>收藏词学习记录</h3><div class="wb-quiz-stats"><span>今日已保存 <strong data-quiz-stat="answered">'+stats.total+'</strong> 题</span><span>答对 <strong data-quiz-stat="correct">'+stats.correct+'</strong> 题</span><span>正确率 <strong data-quiz-stat="accuracy">'+(stats.accuracy===null?'—':stats.accuracy+'%')+'</strong></span><span>'+(stats.checkedIn?'今日已打卡 ✓':'今日待练习')+' · 连续 '+stats.streak+' 天</span></div><p class="micro-note">按北京时间完成日统计本版已保存作答；旧版日汇总保留原口径。未提交草稿不重复计数。'+(progress?.legacyDailyLimited?'旧版日统计仅能恢复最近 30 轮，累计总量保留。':'')+'</p><p><strong>'+due.length+' 个收藏错词到期</strong> · 今日到期 '+groups.due.length+' / 即将到期 '+groups.upcoming.length+' / 已完成 '+groups.completed.length+'</p>'+(due.length?button('复习到期错词 →','review-due'):'<p class="micro-note">答错的词从隔天开始复习；同一天重练不会跳过间隔。</p>')+(wrong.length?'<details class="wb-wrongbook"><summary>错题本 · '+wrong.length+' 词</summary>'+wrong.slice(0,20).map(w=>{const record=reviewState(progress.words[normalizeQuizAnswer(w.en)]);return '<article><strong>'+e(w.en)+'</strong><p>'+e(w.zh)+'</p><small>'+(record.due<=quizDay()?'已到期':'复习日 '+record.due)+' · 间隔巩固 '+record.reviewStage+' / 3</small></article>';}).join('')+(wrong.length>20?'<p class="micro-note">这里只展示前 20 个；选择“错题本”可练习全部。</p>':'')+'</details>':'')+'<details><summary>统计明细与自检</summary>'+quizStatisticsHTML(progress,e)+'</details></section>';}
 function drawSetup(){
  const target=root();if(!target)return;
  const words=allWords(),wrong=wrongWords();
  target.innerHTML='<div class="wb-draft-toolbar"><p id="wb-quiz-draft-status" class="micro-note" role="status">'+e(draftStatus)+'</p>'+button('同步草稿 ↻','sync-draft')+'<span id="wb-quiz-draft-options"></span></div><div class="panel-heading"><div><span class="eyebrow">PRACTICE YOUR OWN WORDS</span><h2>收藏了，也要记得住。</h2></div><span class="badge">收藏词测验</span></div>'+
   '<p class="micro-note">语境词优先考完整搭配：选择搭配、句中拼短语、整句听写提取短语、句中填空。旧收藏继续支持原题型；混合模式四类轮换。答错后按同一词头进入1/3/7天复习。</p>'+
   '<div class="wb-quiz-stats"><span>收藏 <strong>'+words.length+'</strong></span><span>待巩固 <strong>'+wrong.length+'</strong></span><span>已完成 <strong>'+(progress?.rounds??0)+'</strong> 轮</span></div>'+
   dailyPanel()+'<form id="wb-quiz-settings"><div class="wb-quiz-settings"><div class="field"><label for="wb-quiz-mode">怎么考</label><select id="wb-quiz-mode">'+[['spelling','看中文 · 拼英文'],['meaning','看英文 · 选释义'],['listening','听发音 · 拼英文'],['cloze','句中填词 / 填短语'],['usage','语境搭配选择'],['mixed','混合轮换 · 四种题型']].map(([value,label])=>'<option value="'+value+'" '+(mode===value?'selected':'')+'>'+label+'</option>').join('')+'</select></div>'+
   '<div class="field"><label for="wb-quiz-scope">考哪些词</label><select id="wb-quiz-scope">'+[['all','全部收藏'],['filtered','当前筛选的收藏'],['wrong','错题本（'+wrong.length+'）'],['due','今天到期的错词（'+dueWords().length+'）']].map(([value,label])=>'<option value="'+value+'" '+(scope===value?'selected':'')+'>'+label+'</option>').join('')+'</select></div>'+
   '<div class="field"><label for="wb-quiz-limit">本轮题量</label><select id="wb-quiz-limit">'+[[10,'10 题'],[20,'20 题'],[50,'50 题'],[200,'全部 · 最多 200 题']].map(([value,label])=>'<option value="'+value+'" '+(limit===value?'selected':'')+'>'+label+'</option>').join('')+'</select></div></div>'+
   '<button class="button primary" type="submit" '+(!words.length||cloudDraftLoading?'disabled':'')+'>开始考我 →</button><p class="micro-note" role="status">'+e(historyError||(!words.length?'先收藏一个有释义的单词，就可以开始。':'题目随机抽取，不够一轮时考完现有收藏即可。'))+'</p></form>';
  renderDraftStatus();target.querySelector('form').addEventListener('change',()=>{mode=target.querySelector('#wb-quiz-mode').value;scope=target.querySelector('#wb-quiz-scope').value;limit=Number(target.querySelector('#wb-quiz-limit').value);});
  target.querySelector('form').addEventListener('submit',event=>{
   event.preventDefault();mode=target.querySelector('#wb-quiz-mode').value;scope=target.querySelector('#wb-quiz-scope').value;limit=Number(target.querySelector('#wb-quiz-limit').value);
   const pool=poolForScope();
   start(pool);
  });
 }
 function start(pool){
  if(cloudDraftLoading){ctx.toast('正在检查账号草稿，请稍等；断网时会保留本机进度。');return;}
  if(quiz?.attempt&&!['saved','queued'].includes(quiz.saveState)){ctx.toast('先保存上一轮测验记录，再开始新的一轮。');return;}
  if(scope==='due')pool=pool.slice(0,limit);if(scope==='wrong')pool=[...dueWords(),...pool.filter(w=>!dueWords().some(d=>d.key===w.key))].slice(0,limit);const questions=createWordbookQuestions(pool,{mode,limit});
  if(!questions.length){ctx.toast(mode==='meaning'?'选释义至少需要两个不同的中文释义；请添加更多收藏或更换范围。':mode==='usage'?'搭配选择需要至少两条带语境搭配的词；请添加更多语境词或更换范围。':mode==='cloze'?'这个范围缺少含目标词的原句。请先给收藏补充原句，或选择其他题型。':scope==='wrong'?'目前没有待巩固的错词。':'这个范围还没有可测验的收藏词。');return;}
  ctx.stopSpeech?.();quiz={sessionId:crypto.randomUUID(),sessionAccount:draftAccount,questions,at:0,answers:[],input:'',feedback:null,attempt:null,saveState:'',saveError:''};restored=false;persistDraft();drawQuestion();root()?.scrollIntoView({block:'start',behavior:'smooth'});
 }
 function drawQuestion(){
  const target=root();if(!target||!quiz)return;
  const q=quiz.questions[quiz.at],feedback=quiz.feedback;
  const heading=q.target?(q.mode==='usage'?'根据语境与中文提示，选择正确搭配':q.mode==='listening'?'听完整句子，写出对应中文提示的短语':'根据语境与中文提示，填入完整短语'):q.mode==='cloze'?'根据原句，填入收藏的单词或短语':q.mode==='meaning'?'选择正确的中文释义':q.mode==='listening'?'听清声音，写出单词或短语':'根据中文，写出收藏的英文';
  target.innerHTML='<div class="wb-draft-toolbar"><p id="wb-quiz-draft-status" class="micro-note" role="status">'+e(draftStatus)+'</p>'+button('同步草稿 ↻','sync-draft')+'<span id="wb-quiz-draft-options"></span></div><div class="panel-heading"><span class="badge">收藏词测验 · '+(quiz.at+1)+' / '+quiz.questions.length+'</span>'+button('结束本轮','finish')+'</div>'+
   '<progress class="wb-quiz-progress" max="'+quiz.questions.length+'" value="'+quiz.answers.length+'" aria-label="本轮答题进度"></progress>'+
   '<p class="micro-note">'+heading+'</p>'+(restored?'<p class="reader-notice">已恢复同一套测验。答案和当前位置随账号同步，换设备可继续。</p>':'')+(storageFailed?'<p class="reader-notice">本机暂时无法暂存本轮答案，请完成并保存后再关闭页面。</p>':'')+
   (q.target?'<p class="reader-notice">场景：'+e(q.scene)+' · 提示：'+e(q.clue)+'</p>':'')+(q.mode==='listening'?'<div class="wb-quiz-listen">'+button('♫ 播放题目','listen')+button('慢速再听','listen-slow')+'</div>':'<h3 class="wb-quiz-prompt '+(q.mode==='meaning'?'english':'')+'">'+e(q.target?clozePrompt(q):q.mode==='cloze'?clozePrompt(q):q.mode==='meaning'?q.en:q.zh)+'</h3>')+
   (feedback?'':['meaning','usage'].includes(q.mode)?'<div class="wb-quiz-options">'+q.options.map((option,i)=>'<button type="button" class="button" data-wb-quiz="choice" data-choice="'+i+'"><span>'+String.fromCharCode(65+i)+'</span>'+e(option)+'</button>').join('')+'</div>':
   '<form id="wb-quiz-answer-form"><label for="wb-quiz-answer" class="reader-label">你的英文答案</label><input id="wb-quiz-answer" type="text" maxlength="120" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="写出你收藏时的英文…" value="'+e(quiz.input??'')+'" required><div class="actions"><button class="button primary" type="submit">提交答案</button>'+button('还不会 · 看答案','skip')+'</div></form>')+
   (feedback?'<div class="wb-quiz-feedback '+(feedback.correct?'correct':'incorrect')+'" role="status"><strong>'+(feedback.correct?'答对了 ✓':'这个词，再记一次')+'</strong><h3>'+e(q.en)+'</h3><p>'+e(q.zh)+'</p>'+(q.target?'<p><strong>'+e(q.target)+'</strong> · '+e(q.clue)+'</p><p>'+e(q.translation)+'</p>':'')+'<div id="wb-quiz-explanation">'+(q.context?'<blockquote>'+e(q.context)+'</blockquote>'+button('♫ 听原句','example','data-text="'+e(q.context)+'"'):'<p class="micro-note">正在读取例句…</p>')+'</div>'+(!feedback.correct?'<p class="micro-note">你的答案：'+e(feedback.answer||'还没想起来')+'</p>':'')+button('♫ 听正确发音','listen')+'</div><button type="button" class="button primary" data-wb-quiz="next">'+(quiz.at+1===quiz.questions.length?'查看本轮结果 →':'下一题 →')+'</button>':'');
  const form=target.querySelector('#wb-quiz-answer-form');
  if(form){form.addEventListener('submit',event=>{event.preventDefault();answer(form.querySelector('input').value);});form.querySelector('input').addEventListener('input',()=>{quiz.input=form.querySelector('input').value;persistDraft();});if(!ownerWindow?.matchMedia||ownerWindow.matchMedia('(pointer: fine)').matches)form.querySelector('input').focus({preventScroll:true});}
  renderDraftStatus();if(feedback){target.querySelector('[data-wb-quiz="next"]')?.focus({preventScroll:true});const current=quiz,at=quiz.at;if(!q.target)loadLookupStudy(q.en).then(study=>{if(quiz!==current||quiz.at!==at||!quiz.feedback||!ctx.isActive())return;const example=q.context?study?.examples?.find(x=>x.en===q.context):study?.examples?.[0],text=q.context||example?.en,node=root()?.querySelector('#wb-quiz-explanation');if(node)node.innerHTML=text?'<blockquote>'+e(text)+'</blockquote>'+(example?.zh?'<p>'+e(example.zh)+'</p>':'')+button('♫ 听例句','example','data-text="'+e(text)+'"')+(example?.source?'<details><summary>例句来源</summary><small>'+e(example.source)+'</small></details>':'<small>你的收藏原句</small>'):'<p class="micro-note">当前词条未收录例句；可以在查词时补充原句再收藏。</p>';});}
 }
 function answer(value){
  if(!quiz||quiz.feedback||quiz.attempt)return;
  const q=quiz.questions[quiz.at],result={...q,answer:value,correct:gradeQuizAnswer(q,value)};
  ctx.stopSpeech?.();quiz.answers=quiz.answers.filter(a=>normalizeQuizAnswer(a.en)!==normalizeQuizAnswer(q.en));quiz.answers.push(result);quiz.answers.sort((a,b)=>quiz.questions.findIndex(q=>q.key===a.key)-quiz.questions.findIndex(q=>q.key===b.key));quiz.feedback=result;quiz.input='';persistDraft();drawQuestion();
 }
 function finish(){
  if(!quiz||quiz.attempt)return;
  ctx.stopSpeech?.();
  if(!quiz.answers.length){quiz.attempt={id:quiz.sessionId,answers:[]};quiz.saveState='saved';persistDraft();draftStore.clear(quiz.sessionId);sessionSync.clearSelection();quiz=null;drawSetup();return;}
  quiz.attempt={id:quiz.sessionId,completedAt:new Date().toISOString(),answers:quiz.answers.map(({en,zh,mode,answer,target})=>({en,zh,mode,answer,...(target?{target}:{})}))};
  persistDraft();drawResult();saveResult();
 }
 function drawResult(){
  const target=root();if(!target||!quiz?.attempt)return;
  const correct=quiz.answers.filter(a=>a.correct).length,wrong=quiz.answers.filter(a=>!a.correct),total=quiz.answers.length,ready=['saved','queued'].includes(quiz.saveState);
  target.innerHTML='<div class="wb-draft-toolbar"><p id="wb-quiz-draft-status" class="micro-note" role="status">'+e(draftStatus)+'</p>'+button('同步草稿 ↻','sync-draft')+'<span id="wb-quiz-draft-options"></span></div><span class="eyebrow">ROUND COMPLETE</span><h2>这一轮，记住了 '+correct+' / '+total+' 个。</h2><p class="wb-quiz-score">'+Math.round(correct/total*100)+'<small>% 正确率</small></p>'+
   '<p class="micro-note" id="wb-quiz-save-status" role="status">'+e(quiz.saveState==='queued'?'本机已保存 · 等待联网自动提交；云端统计在确认后更新。':ready?'测验记录已保存到账号，电脑和手机可继续练。':quiz.saveState==='error'?quiz.saveError:'正在保存测验记录…')+'</p>'+
   (quiz.saveState==='error'?button('重试保存记录','save'):'')+
   dailyPanel()+'<div class="actions">'+(wrong.length?button('重练本轮错题 · '+wrong.length+' 个','retry-wrong',ready?'':'disabled'):'')+button('再来一轮','again',ready?'':'disabled')+button('返回测验设置','setup',ready?'':'disabled')+'</div>'+
   (quiz.lateAnswers?.length?'<div class="reader-notice"><strong>另有 '+quiz.lateAnswers.length+' 条晚到的离线答案已保留</strong><p>这轮按首次提交时的答案计分；以下后到答案不会丢失，也不会重复计分。</p>'+quiz.lateAnswers.map(a=>'<p>'+e(a.en)+'：'+e(a.answer)+'</p>').join('')+'</div>':'')+
   (wrong.length?'<div class="wb-quiz-wrong"><h3>本轮错题</h3>'+wrong.map(a=>'<article><strong>'+e(a.en)+'</strong><p>'+e(a.zh)+'</p><small>你的答案：'+e(a.answer||'还没想起来')+'</small></article>').join('')+'</div>':'<p class="micro-note">这一轮全部答对了。换个题型，再试试看。</p>');
 }
 async function saveResult(){
  const current=quiz;if(!current?.attempt||current.saveState==='saving'||current.saveState==='saved'||current.saveState==='queued')return;
  current.saveState='saving';persistDraft();drawResult();
  try{await sessionSync.flush();if(current!==quiz||current.sessionAccount!==(ctx.getAccountKey?.()??null))return;current.attempt.answers=current.answers.map(({en,zh,mode,answer})=>({en,zh,mode,answer}));const result=await ctx.request('/api/reader/quiz',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...current.attempt,requireCloudDraft:!!current.sessionAccount,accountKey:current.sessionAccount??undefined})});if(current.sessionAccount!==undefined&&current.sessionAccount!==(ctx.getAccountKey?.()??null))return;if(result.queued){current.saveState='queued';current.saveError='测验已保存到本机队列，联网后自动提交；不会重复计分。';persistDraft();drawResult();return;}progress=result.progress;current.saveState='saved';persistDraft();draftStore.clear(current.sessionId);}
  catch(error){current.saveState='error';current.saveError=error.message+'。本轮答案仍保留在本机，请重试保存。';}
  if(current===quiz){persistDraft();drawResult();}
 }
 async function load(){
  const token=++loadVersion;restoreDraft();cloudDraftLoading=!!ctx.getAccountKey?.();renderDraftStatus();
  const draftLoading=sessionSync.load().then(()=>{if(token!==loadVersion)return;cloudDraftLoading=false;const current=sessionSync.getCurrent();if(current)applyCloudDraft(current);if(quiz?.attempt)ctx.getOffline?.()?.pending().then(jobs=>{if(jobs.some(j=>j.kind==='quiz'&&j.id===quiz?.sessionId)){quiz.saveState='queued';if(ctx.isActive())drawResult();}});renderDraftStatus();});
  try{const result=await ctx.request('/api/reader/quiz');if(token!==loadVersion)return;if(!progress||(result.progress?.rounds??0)>=(progress.rounds??0))progress=result.progress;historyError=result.offline?'离线：显示本机最近可核对记录，云端累计等待联网确认。':'';}
  catch{if(token!==loadVersion)return;historyError='历史测验暂未读取，可以先练习；本轮结果会在结束时尝试保存。';}
  await draftLoading;update();
 }
 function update(){restoreDraft();const target=root();if(!target)return;if(quiz&&target.childElementCount)return;if(quiz?.attempt)drawResult();else if(quiz)drawQuestion();else drawSetup();}
 const handle=event=>{
  const control=event.target.closest('[data-wb-quiz]');if(!control||!ctx.isActive()||!root()?.contains(control))return;
  const action=control.dataset.wbQuiz;
  if(action==='review-due'){if(quiz?.attempt&&!['saved','queued'].includes(quiz.saveState)){ctx.toast('请先保存本轮记录。');return;}scope='due';start(dueWords());}
  else if(action==='example'){ctx.speakQuestion(control.dataset.text,false,false);}
  else if(action==='choose-draft'){const id=root().querySelector('#wb-quiz-other-session')?.value;if(id){captureInput();persistDraft();sessionSync.selectSession(id).catch(()=>{});}}
  else if(action==='sync-draft'){captureInput();persistDraft();sessionSync.flush().then(()=>sessionSync.pull()).catch(()=>{});}
  else if(action==='listen'||action==='listen-slow'){
   const q=quiz?.questions[quiz.at];if(q)ctx.speakQuestion(q.target?q.context:q.en,action==='listen-slow',q.mode==='listening'&&!quiz.feedback);
  }else if(action==='choice'&&quiz&&!quiz.feedback)answer(quiz.questions[quiz.at].options[Number(control.dataset.choice)]??'');
  else if(action==='skip')answer('');
  else if(action==='next'&&quiz?.feedback){ctx.stopSpeech?.();if(++quiz.at===quiz.questions.length)finish();else{quiz.feedback=quiz.answers.find(a=>normalizeQuizAnswer(a.en)===normalizeQuizAnswer(quiz.questions[quiz.at].en))??null;quiz.input='';persistDraft();drawQuestion();}}
  else if(action==='finish')finish();
  else if(action==='save')saveResult();
  else if(action==='setup'&&['saved','queued'].includes(quiz?.saveState)){sessionSync.clearSelection();quiz=null;drawSetup();}
  else if((action==='again'||action==='retry-wrong')&&['saved','queued'].includes(quiz?.saveState)){
   const pool=action==='retry-wrong'?quiz.answers.filter(a=>!a.correct):poolForScope();start(pool);
  }
 };
 ctx.getOffline?.()?.subscribe(event=>{if(event.type!=='saved'||event.job.kind!=='quiz'||event.account!==(ctx.getAccountKey?.()??null))return;progress=event.result.progress;if(quiz?.sessionId===event.job.id){quiz.saveState='saved';persistDraft();draftStore.clear(quiz.sessionId);if(ctx.isActive())drawResult();}else if(ctx.isActive()&&!quiz)drawSetup();});
 ctx.main.addEventListener('click',handle);
 return {load,update,invalidate(){captureInput();persistDraft();loadVersion++;sessionSync.pause();ctx.stopSpeech?.();}};
}
