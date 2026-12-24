import {READING_DEFINITIONS} from './reader-definitions.js';
import {normalizeWord,resolveWord} from './reader-engine.js';

// Common reading senses are curated separately from the unedited source dictionary.
const COMMON={
 graduate:['v. 毕业；获得学位；n. 毕业生','v. / n.'],graduated:['v. 毕业（graduate 的过去式 / 过去分词）','v.'],
 major:['n. 专业；主修科目；a. 主要的；重要的；v. 主修','n. / a. / v.'],
 include:['v. 包括；包含','v.'],includes:['v. 包括；包含（include 的第三人称单数）','v.'],
 element:['n. 要素；组成部分；元素','n.'],elements:['n. 要素；组成部分；元素（复数）','n.'],
 company:['n. 公司；陪伴；同伴','n.'],large:['a. 大的；规模大的；大量的','a.'],
 experience:['n. 经历；经验；v. 经历；体验','n. / v.'],experiences:['n. 经历（复数）；v. 经历；体验','n. / v.'],
 polytechnic:['n. 理工院校；a. 理工科的','n. / a.'],character:['n. 人物；角色；性格；特点','n.'],
 emotion:['n. 情绪；情感','n.'],emotional:['a. 情感的；情绪的','a.'],
 goal:['n. 目标；目的；进球','n.'],research:['n. 研究；调查；v. 研究；调查','n. / v.'],
 carefully:['adv. 仔细地；认真地；小心地','adv.'],continue:['v. 继续；持续','v.'],
 explore:['v. 探索；探究；考察','v.'],turn:['v. 转动；转向；变成；n. 转弯；轮次','v. / n.'],
 express:['v. 表达；表示；n. 快车；快递；a. 快速的；明确的','v. / n. / a.'],
 answer:['n. 答案；回答；v. 回答；回应','n. / v.'],
 bank:['n. 银行；河岸','n.'],charge:['n. 费用；指控；v. 收费；充电；负责','n. / v.'],
 outstanding:['a. 杰出的；出色的；未完成的；未支付的','a.'],
 resilient:['a. 有韧性的；能恢复的；适应力强的','a.'],
 overwhelm:['v. 使不知所措；压倒；使难以承受','v.'],overwhelmed:['a. 不知所措的；难以承受的；v. overwhelm 的过去式 / 过去分词','a. / v.'],
 procrastinate:['v. 拖延；迟迟不做','v.'],procrastination:['n. 拖延；拖延行为','n.'],
 literally:['adv. 按字面意思；确实地（口语中也用于加强语气）','adv.'],
 basically:['adv. 基本上；总的来说','adv.'],actually:['adv. 实际上；事实上','adv.'],
 figure:['n. 数字；人物；图形；v. 认为；估计','n. / v.'],
 'figure out':['弄清楚；想明白；解决','短语'], 'hang out':['闲逛；一起消磨时间','短语'],
 'get along':['相处；进展','短语'], 'put off':['推迟；使反感','短语'],
 'come across':['偶然遇到；给人……的印象','短语'], 'make sense':['有道理；讲得通','短语'],
 'end up':['最终处于……；最后做了……','短语'], 'burn out':['精疲力竭；耗尽精力','短语'],
 'take for granted':['认为……理所当然；不珍惜','短语'],
};
const ALIASES={graduating:'graduate',graduates:'graduate',included:'include',including:'include',characters:'character',companies:'company',emotions:'emotion',goals:'goal',majored:'major',majoring:'major',majors:'major',turned:'turn',turning:'turn',turns:'turn',banks:'bank',charged:'charge',charging:'charge',charges:'charge'};
const CONTEXT=[
 ['major',/\bmajor(?:ed|ing|s)?\s+in\b/i,'v. 主修','v.'],
 ['major',/\b(?:my|your|his|her|our|their)\s+major\b|\bmajor\s+(?:was|is)\b/i,'n. 专业；主修科目','n.'],
 ['major',/\bmajor\s+(?:problem|issue|change|role|factor|reason|part|impact|challenge|concern)/i,'a. 主要的；重要的','a.'],
 ['character',/\b(?:3d|animation|animated|film|movie|game|fictional)\s+character|\bcharacter\s+(?:model|design)/i,'n. 角色；人物','n.'],
 ['turn',/\bturn(?:ed|ing|s)?\b.{0,100}\binto\b/i,'v. 把……转化为……；变成……','v.'],
 ['express',/\b(?:to|can|could|will|would|should)\s+express\b|\bexpress\s+(?:emotion|feeling|idea|view|opinion)/i,'v. 表达；表示','v.'],
 ['answer',/\b(?:to|can|could|will|would|should)\s+answer\b|\banswer\s+(?:your|the|my|his|her|their)\s+questions?\b/i,'v. 回答；回应','v.'],
 ['goal',/\b(?:emotional|research|learning|career|personal|main)\s+goal|\bgoal\s+(?:is|was|of)/i,'n. 目标；目的','n.'],
 ['bank',/\b(?:river|stream)\s+banks?\b|\bbanks?\s+of\s+(?:the\s+)?(?:river|stream)\b/i,'n. 河岸','n.'],
 ['bank',/\b(?:money|account|loan|deposit|withdraw|finance|financial)\b/i,'n. 银行','n.'],
 ['charge',/\bin\s+charge\b/i,'负责；主管（in charge）','短语'],
 ['charge',/\b(?:battery|phone|charger|electric|charging)\b/i,'v. 充电；n. 电量','v. / n.'],
 ['outstanding',/\b(?:debt|payment|balance|invoice|loan|bill)\b/i,'a. 未支付的；未结清的','a.'],
];

export function cleanDictionaryMeaning(value){
 return String(value??'').split(/\n|(?=\[(?:计|医|法|经|化|电|机|建|军|数|生|物|航|商|网络|网络释义)\])/)
  .filter(line=>!/^\s*\[[^\]]+\]/.test(line)).join('\n').trim();
}
export function readingMeaning(en,context='',fallback='',options={}){
 const key=normalizeWord(String(en).trim()),lemma=ALIASES[key]??normalizeWord(options.lemma??key),otherZh=cleanDictionaryMeaning(fallback);
 if(options.meaningEdited)return {zh:String(fallback),otherZh:'',pos:options.pos??'',lemma,meaningLabel:'我的释义'};
 const rule=CONTEXT.find(([word,pattern])=>word===lemma&&pattern.test(context));
 const common=COMMON[key]??COMMON[lemma];
 const zh=rule?.[2]??common?.[0]??READING_DEFINITIONS[lemma]??otherZh;
 return {zh,otherZh:otherZh&&otherZh!==zh?otherZh:'',pos:rule?.[3]??common?.[1]??options.pos??'',lemma,meaningLabel:rule?'文中用法':common||READING_DEFINITIONS[lemma]?'阅读常用义':'词典参考义'};
}
export function localReadingLookup(en,context,dictionary,forms={}){
 const matched=resolveWord(en,dictionary,forms),meaning=readingMeaning(en,context,matched?.entry.zh??'',{lemma:matched?.lemma,pos:matched?.entry.pos});
 if(!meaning.zh)return null;
 return {...meaning,en,ipa:matched?.entry.ipa==='待补充'?'':matched?.entry.ipa??'',source:meaning.meaningLabel==='词典参考义'?'词航词库 · 请结合字幕或原句判断':'词航阅读常用义'};
}
