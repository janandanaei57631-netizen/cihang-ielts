import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {createReadingWordbookUI} from '../../public/reader-wordbook-ui.js';
import {emptyQuizProgress,applyQuizAttempt,validateQuizAttempt} from '../../lib/wordbook-quiz.js';

const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,2));}assert.fail('UI did not reach the expected state');};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
test('existing favorites can be searched, tested, graded, saved, and retested without changing the collection',async()=>{
 const dom=new JSDOM('<main id="main"></main>',{url:'https://cihang.test'});
 const oldDocument=globalThis.document,oldFetch=globalThis.fetch;
 globalThis.document=dom.window.document;dom.window.HTMLElement.prototype.scrollIntoView=function(){};
 let progress=emptyQuizProgress(),saved=[],speech=[],onlineQueries=0;
 const entries=[{en:'cat',zh:'猫'},{en:'dog',zh:'狗'},{en:'figure out',zh:'弄明白'}];
 const documents=entries.map((entry,i)=>({id:'video-'+i,title:'原有收藏',sourceType:'video',updatedAt:'2026-10-27T00:00:00.000Z',entries:[{...entry,meaningEdited:true}]}));
 globalThis.fetch=async(url,options={})=>{
  if(url==='/api/reader/words')return Response.json({documents:[],cursor:null});
  if(url==='/api/reader/vocabulary')return Response.json({documents,cursor:null});
  if(url==='/api/reader/quiz'){
   if(options.method==='POST'){const data=JSON.parse(options.body);saved.push(data);progress=applyQuizAttempt(progress,validateQuizAttempt(data));}
   return Response.json({progress});
  }
  if(url==='/reader-forms.json')return Response.json({});
  if(url.startsWith('/dictionary/'))return new Response(await readFile(new URL('../../public'+url,import.meta.url)));
  if(url==='/api/reader/lookup'){onlineQueries++;throw Error('online translation unavailable');}
  throw Error('Unexpected request '+url);
 };
 const main=document.querySelector('main');
 const ctx={main,esc:escape,toast(){},title:()=>'<h1>阅读词本</h1>',getWords:()=>new Map(),beforeLoad:async()=>true,isActive:()=>true,speak(){},speakSlow(){},stopSpeech(){},speakQuestion:(text,slow,hidden)=>speech.push({text,slow,hidden})};
 const ui=createReadingWordbookUI(ctx);
 const event=(target,type)=>target.dispatchEvent(new dom.window.Event(type,{bubbles:true,cancelable:true}));
 try{
  await ui.render();await waitFor(()=>main.querySelector('#wb-quiz-settings'));
  assert.equal(main.querySelectorAll('.reading-wordbook-card').length,3);
  const lookup=main.querySelector('#reading-lookup-query');lookup.value='serendipity';event(main.querySelector('#reading-lookup-form'),'submit');
  await waitFor(()=>main.querySelector('#reading-lookup-meaning')?.value);
  assert.match(main.querySelector('#reading-lookup-meaning').value,/偶然|奇缘/);assert.equal(onlineQueries,0);
  event(main.querySelector('#wb-quiz-settings'),'submit');
  let current=main.querySelector('#reading-wordbook-quiz');
  const firstPrompt=current.querySelector('.wb-quiz-prompt').textContent;
  const firstAnswer=entries.find(w=>w.zh===firstPrompt).en;
  for(let i=0;i<3;i++){
   const prompt=current.querySelector('.wb-quiz-prompt').textContent;
   current.querySelector('input').value=i===0?'incorrect':entries.find(w=>w.zh===prompt).en;
   event(current.querySelector('#wb-quiz-answer-form'),'submit');
   assert.ok(current.querySelector('.wb-quiz-feedback'));current.querySelector('[data-wb-quiz="next"]').click();
  }
  await waitFor(()=>current.querySelector('#wb-quiz-save-status')?.textContent.includes('已保存'));
  assert.equal(saved.length,1);assert.equal(progress.correct,2);assert.equal(progress.answered,3);
  current.querySelector('[data-wb-quiz="retry-wrong"]').click();
  assert.ok(current.textContent.includes('1 / 1'));current.querySelector('input').value=firstAnswer;
  event(current.querySelector('form'),'submit');current.querySelector('[data-wb-quiz="next"]').click();
  await waitFor(()=>current.querySelector('#wb-quiz-save-status')?.textContent.includes('已保存'));
  assert.equal(progress.rounds,2);assert.equal(progress.words[firstAnswer].lastCorrect,true);
  current.querySelector('[data-wb-quiz="setup"]').click();
  current.querySelector('#wb-quiz-mode').value='listening';event(current.querySelector('form'),'submit');
  assert.equal(current.querySelector('.wb-quiz-prompt'),null);
  assert.equal(current.querySelector('input').getAttribute('type'),'text');
  current.querySelector('[data-wb-quiz="listen"]').click();assert.equal(speech.at(-1).hidden,true);
  assert.ok(entries.some(w=>w.en===speech.at(-1).text));
  assert.equal(main.querySelectorAll('.reading-wordbook-card').length,3);assert.equal(documents.length,3);
 }finally{ui.invalidate();globalThis.document=oldDocument;globalThis.fetch=oldFetch;dom.window.close();}
});
