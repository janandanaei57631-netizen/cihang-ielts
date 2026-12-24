import {speechChunks} from './speech-chunks.js';
import {readingRate,rankVoices} from './voice-choice.js';

export function createDeviceSpeechPlayer({synthesis=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,onStatus=()=>{},startTimeoutMs=4000,playbackTimeoutMs=0}={}){
 let version=0,utterance=null,timer=null,settle=null,resume=null;
 function stop(){version++;clearTimeout(timer);resume=null;settle?.({cancelled:true});settle=null;utterance=null;try{synthesis?.cancel();}catch{}}
 function continuePlayback(){resume?.();}
 async function speak(text,{lang='en-US',rate=1,voice=null}={}){
  stop();const token=version;
  if(!synthesis||!Utterance)return {ok:false,error:Error('当前设备没有可用的朗读引擎')};
  let available=[];try{available=synthesis.getVoices?.()??[];}catch{}
  const selected=available.find(v=>v.voiceURI===voice?.voiceURI&&(lang.startsWith('en')?/^en-(US|GB)$/i.test(v.lang??''):(v.lang??'').toLowerCase().startsWith('zh')))??(lang.startsWith('en')?rankVoices(available.filter(v=>/^en-(US|GB)$/i.test(v.lang??'')),lang)[0]:available.find(v=>v.lang?.startsWith('zh')))??null;
  const chunks=speechChunks(text);
  for(let i=0;i<chunks.length;i++){
   if(token!==version)return {cancelled:true};
   const result=await new Promise(resolve=>{
    let finished=false,inProgress=false,runNumber=0;
    const finish=result=>{if(finished)return;finished=true;clearTimeout(timer);settle=null;resume=null;resolve(result);};
    settle=finish;
    const run=()=>{
     if(finished||inProgress)return;if(token!==version){finish({cancelled:true});return;}inProgress=true;const runId=++runNumber;
     const u=new Utterance(chunks[i]);utterance=u;
     if(selected)u.voice=selected;
     u.lang=selected?.lang??lang;u.rate=readingRate(rate);u.pitch=1;u.volume=1;
     u.onstart=()=>{if(finished||runId!==runNumber||token!==version)return;clearTimeout(timer);timer=setTimeout(()=>{finish({ok:false,error:Error('设备朗读中断'),remainingText:chunks.slice(i).join(' ')});try{synthesis.cancel();}catch{}},playbackTimeoutMs||Math.max(20000,chunks[i].length*200/Math.max(.5,rate)+15000));onStatus('playing','正在朗读 · '+(selected?.name??lang)+' · '+u.rate.toFixed(2).replace(/0$/,'')+'×');};
     u.onend=()=>{if(!finished&&runId===runNumber&&token===version)finish({ok:true});};
     u.onerror=event=>{
      if(finished||runId!==runNumber||token!==version)return;
      clearTimeout(timer);
      if(event.error==='not-allowed'){inProgress=false;resume=run;onStatus('paused','点击“继续播放”即可听到声音');return;}
      finish({ok:false,error:Error('设备朗读未能启动'),remainingText:chunks.slice(i).join(' ')});
     };
     timer=setTimeout(()=>{if(finished||runId!==runNumber||token!==version)return;finish({ok:false,error:Error('设备朗读没有响应'),remainingText:chunks.slice(i).join(' ')});try{synthesis.cancel();}catch{}},startTimeoutMs);
     try{synthesis.resume?.();synthesis.speak(u);}catch(error){finish({ok:false,error,remainingText:chunks.slice(i).join(' ')});}
    };
    run();
   });
   if(!result.ok)return result;
  }
  if(token===version){utterance=null;onStatus('end','朗读完成 · 可再听或慢速跟读');}
  return {ok:true};
 }
 return {speak,stop,continuePlayback};
}
