import {applyOperation,validateOperation,dayKey} from './engine.js';

export function updateSettings(ctx,config){
 const event=validateOperation({id:crypto.randomUUID(),day:dayKey(),type:'config',config});
 applyOperation(ctx.getState(),event);
 ctx.save(event);
 return event;
}

export function bindSettings(ctx){
 const {$,toast,fillVoices}=ctx,update=config=>updateSettings(ctx,config);
 fillVoices();
 $('#reading-mode').addEventListener('change',e=>update({readingMode:e.target.value}));
 $('#speech-style')?.addEventListener('change',e=>update({speechStyle:e.target.value}));
 $('#plan-form').addEventListener('submit',e=>{
  e.preventDefault();
  update({newTarget:Number($('#new-target').value),reviewTarget:Number($('#review-target').value),minutes:Number($('#daily-minutes').value),startLevel:$('#start-level').value,targetBand:$('#target-band').value,examDate:$('#exam-date').value});
  toast('每日计划已记录，正在同步到账号。');
 });
 $('#accent').addEventListener('change',e=>{update({accent:e.target.value,voiceURI:''});fillVoices();});
 $('#voice-select').addEventListener('change',e=>{update({voiceURI:e.target.value});fillVoices();});
 $('#speech-rate').addEventListener('input',e=>{
  update({rate:Number(e.target.value)});
  $('#rate-label').textContent=ctx.getState().config.rate.toFixed(2).replace(/0$/,'')+'×';
 });
}
