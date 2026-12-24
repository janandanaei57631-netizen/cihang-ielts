import {speechChunks} from './speech-chunks.js';
const SILENCE='data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA';
export function createCloudSpeechPlayer({createAudio=()=>new Audio(),fetchImpl=fetch,urlAPI=URL,onStatus=()=>{},requestTimeoutMs=12000,startTimeoutMs=6000,playbackTimeoutMs=0}={}){
 let audio=null,version=0,controller=null,objectURL=null,resume=null,finishSegment=null,cacheBytes=0;
 const cache=new Map();
 const status=(token,...args)=>{if(token===version)onStatus(...args);};
 function release(){if(objectURL){urlAPI.revokeObjectURL(objectURL);objectURL=null;}}
 function stop(){version++;controller?.abort();controller=null;finishSegment?.();finishSegment=null;resume=null;if(audio){audio.onended=null;audio.onerror=null;audio.onplaying=null;audio.pause();audio.removeAttribute('src');audio.load();}release();}
 function startAudio(token,rate,text){
  if(token!==version)return Promise.resolve();
  audio.playbackRate=rate;audio.preservesPitch=true;
  return new Promise((resolve,reject)=>{
   let finished=false,starting=false,started=false,timer;
   const finish=error=>{if(finished)return;finished=true;clearTimeout(timer);audio.onended=null;audio.onerror=null;audio.onplaying=null;finishSegment=null;resume=null;error?reject(error):resolve();};
   const playing=()=>{if(finished||token!==version||started)return;started=true;clearTimeout(timer);status(token,'playing');timer=setTimeout(()=>finish(Error('音频播放中断，正在切换备用声音')),playbackTimeoutMs||Math.max(20000,text.length*150/Math.max(.5,rate)+15000));};
   finishSegment=()=>finish();audio.onended=()=>finish();audio.onerror=()=>finish(Error('音频未能播放，请重试'));audio.onplaying=playing;
   const play=()=>{
    if(finished||starting||token!==version)return;starting=true;
    timer=setTimeout(()=>finish(Error('音频没有开始播放，正在切换备用声音')),startTimeoutMs);
    Promise.resolve().then(()=>{if(finished||token!==version)return;return audio.play();}).then(()=>{starting=false;if(!finished&&token===version)playing();}).catch(error=>{
     starting=false;if(finished)return;if(token!==version){finish();return;}clearTimeout(timer);
     if(error.name==='NotAllowedError'){resume=play;status(token,'paused','点击“继续播放”即可听到声音');}
     else finish(Error('音频未能播放，请重试'));
    });
   };play();
  });
 }
 async function speak(text,voice,rate=1){
  stop();const token=version,chunks=speechChunks(text,1600);let currentPart=0;
  try{
   audio??=createAudio();audio.src=SILENCE;Promise.resolve(audio.play()).catch(()=>{});
   for(let i=0;i<chunks.length;i++){
    if(token!==version)return {cancelled:true};currentPart=i;
    status(token,'loading','正在准备声音'+(chunks.length>1?' · '+(i+1)+'/'+chunks.length+' 段':'')+'…');
    const key=voice.shortName+'\n'+chunks[i];let entry=cache.get(key);
    if(!entry){
     controller=new AbortController();const current=controller,deadline=setTimeout(()=>current.abort(),requestTimeoutMs);
     try{
      const response=await fetchImpl('/api/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:chunks[i],voice:voice.shortName}),signal:current.signal});
      if(token!==version)return {cancelled:true};
      if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error??'在线语音暂不可用');}
      if(!response.headers.get('content-type')?.startsWith('audio/'))throw Error('音频没有正确返回');
      const blob=await response.blob();if(!blob.size||blob.size>4000000)throw Error('音频内容无效');
      entry={blob,provider:response.headers.get('x-speech-provider')};
     }finally{clearTimeout(deadline);if(controller===current)controller=null;}
     if(token!==version)return {cancelled:true};
     cache.set(key,entry);cacheBytes+=entry.blob.size;
     while(cache.size>24||cacheBytes>24000000){const first=cache.keys().next().value;cacheBytes-=cache.get(first).blob.size;cache.delete(first);}
    }else{cache.delete(key);cache.set(key,entry);}
    if(token!==version)return {cancelled:true};if(entry.provider)status(token,'provider',entry.provider);
    audio.pause();release();objectURL=urlAPI.createObjectURL(entry.blob);audio.src=objectURL;
    await startAudio(token,rate,chunks[i]);
   }
   if(token===version){release();status(token,'end');return {ok:true};}
  }catch(error){if(token===version){audio?.pause();release();status(token,'error',error.name==='AbortError'?'在线语音等待超时，正在切换设备声音…':error.message);return {ok:false,error,remainingText:chunks.slice(currentPart).join(' ')};}}
  return {cancelled:true};
 }
 return {speak,stop,continuePlayback(){resume?.();}};
}
