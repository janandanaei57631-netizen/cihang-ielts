let forms=null,pending=null,retryAt=0;
const dictionaries=new WeakMap();
export function readingDictionary(words){
 const cached=dictionaries.get(words);if(cached?.size===words.size)return cached.dictionary;
 const dictionary=new Map([...words.values()].filter(w=>typeof w.word==='string').map(w=>[w.word.toLowerCase(),w]));
 dictionaries.set(words,{size:words.size,dictionary});return dictionary;
}
export async function readingForms({fetchImpl=fetch,timeoutMs=3000}={}){
 if(forms)return forms;if(pending)return pending;if(Date.now()<retryAt)return {};
 pending=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{const r=await Promise.resolve().then(()=>fetchImpl('/reader-forms.json',{signal:controller.signal}));if(!r.ok)throw Error('forms unavailable');const data=await r.json();if(!data||Array.isArray(data)||typeof data!=='object')throw Error('invalid forms');forms=data;return forms;}
 catch{retryAt=Date.now()+30000;return {};}
 finally{clearTimeout(timer);pending=null;}})();return pending;
}

export const cachedReadingForms=()=>forms??{};
