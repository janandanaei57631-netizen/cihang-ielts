import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createAudioCheckUI,AUDIO_CHECKS} from '../../public/audio-check.js';
import {speechChunks} from '../../public/speech-chunks.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){const dom=new JSDOM('<main></main>',{url:'https://test'}),main=dom.window.document.querySelector('main');let pending=null,fail=false,active=true;const calls=[];const stopSpeech=()=>{pending?.({cancelled:true});pending=null;};const speak=(text,lang,options)=>{calls.push({text,lang,options});stopSpeech();return new Promise(resolve=>{pending=resolve;queueMicrotask(()=>{if(pending===resolve){pending=null;resolve({ok:!fail});}});});};const ui=createAudioCheckUI({main,title:()=>'<h1>手机朗读自测</h1>',escape:s=>String(s??''),speak,stopSpeech,isActive:()=>active});ui.render();return {dom,main,ui,calls,set fail(v){fail=v;},set active(v){active=v;},click(action,id=''){main.querySelector('[data-audio-check="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).click();},close(){ui.invalidate();dom.window.close();}};}
test('audio self-test does not mark engine completion as a human-verified pass',async()=>{
 const f=fixture();try{f.click('start');await tick();assert.match(f.main.querySelector('[data-audio-item="rapid"]').textContent,/待你确认/);assert.equal(JSON.parse(f.dom.window.localStorage.getItem('cihang-audio-check-v24')).results.rapid.status,'confirm');assert.ok(!f.main.textContent.includes('本机听感已逐项确认'));f.click('fail','rapid');assert.match(f.main.querySelector('[data-audio-item="rapid"]').textContent,/你确认本项没有出声/);}finally{f.close();}
});
test('all five checks use the supplied speech path, require confirmations, and persist the device report',async()=>{
 const f=fixture();try{f.click('start');for(const check of AUDIO_CHECKS){await tick();assert.match(f.main.querySelector('[data-audio-item="'+check.id+'"]').textContent,/待你确认/);f.click('pass',check.id);}await tick();assert.match(f.main.textContent,/5 \/ 5 项通过/);const report=JSON.parse(f.dom.window.localStorage.getItem('cihang-audio-check-v24'));assert.ok(AUDIO_CHECKS.every(c=>report.results[c.id].status==='passed'));assert.equal(f.calls.filter(c=>['one','two','three'].includes(c.text)).length,3);const long=f.calls.find(c=>c.options.deviceOnly);assert.ok(speechChunks(long.text).length>1);assert.deepEqual(f.calls.slice(-2).map(c=>c.options.rate),[.65,1.25]);}finally{f.close();}
});
test('failed playback cannot be confirmed as passed and navigation suppresses stale report changes',async()=>{
 const f=fixture();try{f.fail=true;f.click('start');await tick();assert.equal(f.main.querySelector('[data-audio-check="pass"][data-id="rapid"]').disabled,true);assert.match(f.main.textContent,/播放器未完成/);f.fail=false;f.click('run','long');f.active=false;f.ui.invalidate();f.main.innerHTML='another page';await tick();assert.equal(f.main.textContent,'another page');}finally{f.close();}
});
