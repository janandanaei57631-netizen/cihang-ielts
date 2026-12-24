export function createSpeechFallback({cloudPlayer,devicePlayer,getBackupVoice,onStatus=()=>{},onCloudVoice=()=>{},now=Date.now,retryDelayMs=180}){
 const cloudDownUntil=new Map();
 const attempt=async action=>{try{return await action();}catch(error){return {ok:false,error};}};
 return {async speak({text,voice,lang,rate,isCurrent=()=>true,deviceOnly=false,preferDevice=false}){
  let remaining=text,lastError;
  for(let round=0;round<2;round++){
   if(!isCurrent())return {cancelled:true};
   if(round){onStatus('retrying','这一段未能播放，正在自动重试一次…');if(retryDelayMs)await new Promise(resolve=>setTimeout(resolve,retryDelayMs));if(!isCurrent())return {cancelled:true};}
   let engines;
   const canCloud=voice?.cloud&&(round>0||now()>=(cloudDownUntil.get(voice.shortName)??0));
   if(deviceOnly)engines=['device'];else if(preferDevice)engines=['device','cloud'];else engines=canCloud?['cloud','device']:['device','cloud'];
   for(const engine of engines){
    if(!isCurrent())return {cancelled:true};
    const selected=voice?.cloud?voice:getBackupVoice();
    let result;
    if(engine==='cloud'){if(!selected)continue;onCloudVoice(selected,rate);result=await attempt(()=>cloudPlayer.speak(remaining,selected,rate));if(isCurrent()&&!result?.ok&&!result?.cancelled)cloudDownUntil.set(selected.shortName,now()+60000);}
    else result=await attempt(()=>devicePlayer.speak(remaining,{lang,rate,voice}));
    if(!isCurrent()||result?.cancelled)return {cancelled:true};if(result?.ok)return result;
    lastError=result?.error;remaining=result?.remainingText??remaining;
   }
  }
  onStatus('error','重试后仍未能播放。请点“再听”或“设备声音点按朗读”，并检查音量与网络。');
  return {ok:false,error:lastError,remainingText:remaining};
 }};
}
