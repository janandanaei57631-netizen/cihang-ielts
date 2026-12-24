const chunks=new Map(),pending=new Map();let coreTask=null;
const prefix=word=>String(word).toLowerCase().replace(/[^a-z]/g,'').slice(0,2).padEnd(2,'_');
export const cachedLookupStudy=word=>chunks.get(prefix(word))?.[String(word).toLowerCase()]??null;
export async function loadLookupStudy(word,{fetchImpl=fetch}={}){
 const key=prefix(word);if(!/^[a-z][a-z_]$/.test(key))return null;
 if(!chunks.has(key)&&!pending.has(key))pending.set(key,(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);try{const r=await fetchImpl('/dictionary-study/'+key+'.json',{signal:controller.signal});if(!r.ok)return null;const data=await r.json();if(!data||typeof data!=='object'||Array.isArray(data))return null;chunks.set(key,data);while(chunks.size>32)chunks.delete(chunks.keys().next().value);return data;}catch{return null;}finally{clearTimeout(timer);pending.delete(key);}})());
 const data=chunks.get(key)??await pending.get(key);return data?.[String(word).toLowerCase()]??null;
}
export async function prefetchLookupStudy(words,{signal,fetchImpl=fetch,connection=globalThis.navigator?.connection}={}){
 if(connection?.saveData||/^(slow-)?2g$/.test(connection?.effectiveType??''))return;
 const unique=[...new Map(words.map(word=>[prefix(word),word])).values()].slice(0,12);
 for(let i=0;i<unique.length;i+=2){if(signal?.aborted)return;await Promise.all(unique.slice(i,i+2).map(word=>loadLookupStudy(word,{fetchImpl})));}
}
export async function highFrequencyDictionary({fetchImpl=fetch}={}){
 if(!coreTask)coreTask=(async()=>{const c=new AbortController(),timer=setTimeout(()=>c.abort(),3000);try{const r=await fetchImpl('/dictionary-core.json',{signal:c.signal});if(!r.ok)throw Error('core unavailable');return await r.json();}catch{coreTask=null;return {};}finally{clearTimeout(timer);}})();return coreTask;
}
export function studySections(study,{escape:e,speakButton,context=''}={}){
 const examples=[...(context?[{en:context,zh:'',label:'你的收藏原句',source:''}]:[]),...(study?.examples??[]).filter(x=>x.en!==context)];
 return '<section class="lookup-layer"><h4>例句 / 原始用例</h4>'+(examples.length?examples.slice(0,2).map(x=>'<div class="lookup-example">'+speakButton(x.en)+(x.zh?'<p>'+e(x.zh)+'</p>':'')+'<small>'+e(x.label)+'</small>'+(x.source?'<details><summary>例句来源</summary><small>'+e(x.source)+'</small></details>':'')+'</div>').join(''):'<p class="micro-note">当前词条未收录例句，可在查词框补充原句后收藏。</p>')+'</section>'+
 '<section class="lookup-layer"><h4>搭配</h4>'+((study?.collocations??[]).length?study.collocations.slice(0,6).map(x=>'<p>'+speakButton(x.en)+'<span>'+e(x.zh)+'</span></p>').join(''):'<p class="micro-note">当前词条未收录已整理的搭配。</p>')+'</section>'+
 '<section class="lookup-layer"><h4>词根 / 词缀与词形</h4>'+((study?.morphemes??[]).length?study.morphemes.map(x=>'<p><strong>'+e(x.form)+'</strong> · '+e(x.kind)+' · '+e(x.meaning)+'</p><small>'+e(x.note)+'</small>').join(''):'<p class="micro-note">未收录可核对的词根或词缀分析。</p>')+(study?.forms?'<p>词形：'+e(study.forms)+'</p>':'')+(study?.derived?'<p>派生词：'+e(study.derived)+'</p>':'')+'</section>';
}
