import {microsoftEquivalent} from './microsoft-voices.js';
export function rankVoices(voices,accent='en-US'){
 return voices.filter(v=>v.lang.toLowerCase().startsWith('en')).map((voice,index)=>{
  const name=(voice.name+' '+(voice.voiceURI??'')).toLowerCase();
  const quality=/natural|neural|premium|enhanced/.test(name)?60:/google/.test(name)?30:0;
  const region=voice.lang.toLowerCase()===accent.toLowerCase()?100:0;
  const microsoft=/microsoft/.test(name)&&/natural|neural/.test(name)?2000:0;
  return {voice,index,score:region+quality+(voice.cloud?10000:microsoft)+(voice.native?1000:0)+(voice.localService===false?8:0)};
 }).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.voice);
}
export function chooseVoice(voices,{accent='en-US',voiceURI='',lang='en'}={}){
 if(lang!=='en')return voices.find(v=>v.cloud&&v.lang.toLowerCase()==='zh-cn')??voices.find(v=>v.lang.toLowerCase()==='zh-cn')??voices.find(v=>v.lang.toLowerCase().startsWith('zh'))??null;
 const ordered=rankVoices(voices,accent);
 return microsoftEquivalent(voiceURI,ordered)??ordered.find(v=>v.voiceURI===voiceURI)??ordered[0]??null;
}
export function readingRate(rate,mode='normal'){
 const base=Math.max(.5,Math.min(1.5,Number(rate)||1));
 return mode==='follow'?Math.max(.5,Math.min(.8,base)):base;
}
