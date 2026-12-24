export function localSpeechRequest(text,lang,voice,config,id){
 return {id:String(id),text,voice:voice.voiceURI.slice('cihang-ai:'.length),lang:lang==='zh'?'Chinese':'English',accent:config.accent,style:config.speechStyle??'natural',rate:Math.max(.5,Math.min(1.5,Number(config.rate)||1))};
}
export function localSpeechStatus(event,id){
 if(event.id!==undefined&&event.id!==String(id))return null;
 return {
  loading:'正在加载本地 AI · 首次约 16 秒…',
  ready:'本地 AI 已就绪，正在准备声音…',
  generating:'正在生成自然语音…',
  playing:'正在朗读 · 本地 AI',
  end:'朗读完成 · 可再听或慢速跟读',
  error:'AI 朗读未完成 · 请点再听重试，或在设置中切换声音'
 }[event.kind]??null;
}
