import {guidedRoute} from './guided-learning.js';
import {planFor} from './learning.js';
import {dayKey,dayLog,queues} from './engine.js';
import {focusedLearning,visibleLessonRoute} from './module-visibility.js';

export function createGuidedHome(ctx){
 let revision=0;
 const button=(label,action,extra='',primary=false)=>`<button class="button ${primary?'primary':''}" data-action="${action}" ${extra}>${label}</button>`;
 return {async render(){
  const token=++revision;
  const bank=await ctx.courseBank();
  if(token!==revision||ctx.page()!=='today')return;
  const s=ctx.state(),route=visibleLessonRoute(guidedRoute(s,bank),ctx.moduleVisibility),plan=planFor(s,dayKey()),log=dayLog(s),q=queues(s,ctx.words(),ctx.order());
  const e=ctx.esc,unit=route.unit;
  if(focusedLearning(ctx.moduleVisibility)){
   ctx.main.innerHTML=ctx.title('WORDS / READING','背单词，用阅读记得更牢。',`今天已学习 ${Math.floor(log.seconds/60)} 分钟 · 单词和文章都能点按听发音`)+
    `<div class="guided-tool-grid"><section class="panel"><span class="badge">背单词</span><h2>学新词，复习收藏词</h2><p>用释义、搭配和例句记词，测验后复习错题。</p><div class="actions">${button('打开阅读词本','nav','data-target="reader-words"',true)}${button('学习新词','session','data-mode="new"')}${button('完整词库','nav','data-target="library"')}</div>${q.due.length?`<p>${q.due.length} 个词到期，可先温习。</p>${button('复习到期词','guided-review')}`:''}</section><section class="panel"><span class="badge">阅读</span><h2>阅读文章与 PDF</h2><p>读文章巩固词汇，点词看释义、听发音，收藏原句和搭配。</p>${button('打开阅读精学','nav','data-target="reader"',true)}</section></div>`+
    `<section class="panel section-gap"><div class="panel-heading"><h2>继续分级课程</h2><span class="badge">${e(route.level)}</span></div><h3>${e(unit?.title??'当前课')}</h3><p>${route.done===route.total?'本课当前可见内容已完成，可回顾词汇或继续阅读。':e(route.next.how)}</p>${button(route.done===route.total?'回顾本课词汇':`继续${e(route.next.label)}`,'guided-start','',true)} ${button('查看课程材料','nav','data-target="course"')}<p class="micro-note">当前展示词汇、语法和阅读，课程记录与原解锁规则保持原样。</p></section>`+
    `<section class="panel section-gap"><h2>今天的学习</h2><p>已学习 <strong id="minutes-metric">${Math.floor(log.seconds/60)}</strong> 分钟；学习时计时，休息时暂停。</p>${ctx.clockHTML()}</section>`;
   return;
  }
  const grammar=Math.min(10,Math.max(1,Math.floor(plan.blocks[1].minutes/3)));
  const minutes=[plan.blocks[1].minutes-grammar,grammar,plan.blocks[2].minutes,plan.blocks[3].minutes,plan.blocks[4].minutes,plan.blocks[5].minutes];
  ctx.main.innerHTML=ctx.title('ONE LESSON AT A TIME','今天从这里开始。',`每天 ${plan.minutes} 分钟 · 跟着当前课，一步一步学`)+
   `<section class="guided-hero"><div><span class="badge">${e(route.level)} · 第 ${e(unit?.order??unit?.id?.split('-')[1]??1)} 课</span><h2>${route.complete?'已完成这条教学路线':e(unit?.title??'准备你的第一课')}</h2><p>${route.complete?'可以回到已学课程巩固，或在更多工具中进入雅思专项。':e(unit?.goal??'先从日常英语起步。')}</p><div class="guided-current"><small>${route.first?'第一次来，直接从下面这一步开始':'接着上次的进度'}</small><strong>${route.complete?'回顾与巩固':`第 ${route.steps.findIndex(x=>x.id===route.next.id)+1} / 6 步 · ${e(route.next.label)}`}</strong><p>${e(route.next.how)}</p></div>${button(route.complete?'回顾已学课程 →':route.first?'开始第一课 →':`继续${e(route.next.label)} →`,'guided-start','',true)}</div><div class="guided-progress"><span>本课已完成</span><strong>${route.done}<small> / 6 步</small></strong><div class="guided-track" role="progressbar" aria-label="当前课进度" aria-valuemin="0" aria-valuemax="6" aria-valuenow="${route.done}"><i style="width:${route.done/6*100}%"></i></div><span>${route.completedUnits} / ${route.totalUnits} 课已完成</span></div></section>`+
   `<section class="panel section-gap"><div class="panel-heading"><h2>这一课怎么学</h2><span class="badge">完成后自动推荐下一步</span></div><ol class="guided-step-list">${route.steps.map((step,i)=>`<li class="${step.done?'done':step.id===route.next.id?'current':''}"><span>${step.done?'✓':i+1}</span><div><strong>${e(step.label)}</strong><small>${step.done?'已完成':step.id===route.next.id?'现在学这一步':'接下来学习'}</small></div></li>`).join('')}</ol><p class="micro-note">词汇、语法、听力和阅读独立测验达到 80%，口语和写作完成任务自检后，进入下一课。没通过就留在当前步巩固。</p></section>`+
   `<section class="guided-support section-gap"><div class="panel"><h2>${q.due.length?'先温习昨天的内容':'每天留一点时间巩固'}</h2><p>${q.due.length?`有 ${q.due.length} 个到期词，温习后回到当前课。`:'目前没有到期词。先学当前课；每天用复习时段回忆今天的词和例句。'}</p>${q.due.length?button('复习到期词','guided-review'):''}<p class="micro-note">今天已学习 <strong id="minutes-metric">${Math.floor(log.seconds/60)}</strong> / ${plan.minutes} 分钟。开始当前课时自动计时；休息时暂停。</p>${ctx.clockHTML()}</div><details class="panel guided-schedule"><summary>查看今天的 ${plan.minutes/60} 小时安排</summary><ul><li>复习与巩固：${plan.blocks[0].minutes} 分钟</li>${route.steps.map((step,i)=>`<li>${e(step.label)}：${minutes[i]} 分钟</li>`).join('')}</ul><p>总计 ${plan.minutes} 分钟，休息另计。按当前课内容精学、重听、回听和修改；完成一课后再进入下一课。</p><p class="micro-note">完整词库的新词目标是补充练习上限，当前设为 ${plan.newTarget} 词，不是进入第一课的前提。</p></details></section>`+
   `<details class="panel section-gap guided-optional"><summary>已经学过英语？查看起点定位</summary><p>默认从 A1 起步。已有基础时，可以完成 48 题定位，再选择建议起点；结果仅用于本 App 排课。</p>${button('做起点定位','guided-placement')}</details><p class="guided-bottom">找单词、雅思专项和朗读设置都在“更多工具”；先跟着当前课学习即可。</p>`;
 }};
}
