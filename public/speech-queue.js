export function preferGestureSpeech(navigatorLike){
 const agent=navigatorLike?.userAgent??'',ios=/iPad|iPhone|iPod/i.test(agent)||/Macintosh/i.test(agent)&&(navigatorLike?.maxTouchPoints??0)>1;
 return ios&&/Safari/i.test(agent)&&!/CriOS|FxiOS|EdgiOS/i.test(agent);
}
export function createSpeechQueue({player,cloudPlayer,devicePlayer,onState=()=>{}}){
 let version=0,state='idle',engine=null,lastError=null;
 const emit=(kind,message)=>{state=kind;onState(kind,message);};
 function stop(){version++;cloudPlayer.stop();devicePlayer.stop();engine=null;lastError=null;emit('cancelled');}
 function handle(source,kind,message){
  if(['idle','cancelled','ended','error'].includes(state))return;
  if(kind==='provider'){onState(kind,message);return;}
  if(kind==='error'){lastError=message;return;}
  if(kind==='end')return;
  engine=source;emit(kind==='loading'?'loading':kind,message);
 }
 function notify(kind,message){if(kind==='error')lastError=message;else emit(kind,message);}
 function speak(options){
  stop();const token=version;emit('loading','准备朗读…');
  let pending;
  // Start synchronously within the tap so Web Speech on iOS keeps user activation.
  try{pending=player.speak({...options,isCurrent:()=>token===version&&(options.isCurrent?.()??true)});}catch(error){pending=Promise.resolve({ok:false,error});}
  return Promise.resolve(pending).then(result=>{
   if(token!==version)return {cancelled:true};
   if(result?.ok)emit('ended','朗读完成 · 可再听或慢速跟读');
   else if(!result?.cancelled)emit('error',lastError??'重试后仍未能播放，请点“再听”或“设备声音点按朗读”。');
   return result;
  },error=>{if(token===version)emit('error','朗读未能启动，请点“再听”或“设备声音点按朗读”。');return {ok:false,error};});
 }
 return {speak,stop,handle,notify,resume(){if(state!=='paused')return;if(engine==='device')devicePlayer.continuePlayback();else if(engine==='cloud')cloudPlayer.continuePlayback();},getState:()=>({state,version,engine})};
}
