const CACHE='cihang-cloud-v35';
const DATA_CACHE='cihang-library-v1';
const isData=pathname=>/^\/(?:data\/[^/]+\.json|dictionary\/[a-z_]{2}\.json|dictionary-study\/[a-z_]{2}\.json|dictionary-core\.json|reader-forms\.json|cefr-vocabulary\.json|curriculum-content\.json)$/.test(pathname);
const SHELL=['./','./styles.css','./course.css','./guided.css','./app.js','./module-visibility.js','./login-recovery.js','./reader.css','./reader-ui.js','./reader-wordbook.js','./reader-wordbook-ui.js','./reader-engine.js','./reader-import.js','./reader-phrases.js','./reader-definitions.js','./reader-meanings.js','./reader-forms.json','./theme.js','./theme.css','./settings-events.js','./activity.js','./guided-home.js','./guided-learning.js','./voice-choice.js','./speech-chunks.js','./local-speech.js','./microsoft-voices.js','./cloud-speech.js','./device-speech.js','./speech-fallback.js','./reader-lookup.js','./wordbook-quiz.js','./wordbook-quiz-ui.js','./quiz-draft.js','./lookup-study.js','./lazy-ui.js','./audio-check.js','./offline-store.js','./offline-learning.js','./offline-runtime.js','./device-diagnostics.js','./virtual-list.js','./quiz-review.js','./quiz-statistics.js','./quiz-session.js','./quiz-session-sync.js','./speech-queue.js','./speech-language.js','./request-json.js','./reader-resources.js','./engine.js','./cloud.js','./learning.js','./course-ui.js','./curriculum-engine.js','./curriculum-key.js','./curriculum-content.json','./cefr-vocabulary.json','./upgrade-ui.js','./writing-rules.js','./word-key.js','./training-key.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./data/index.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.filter(path=>!/(?:cefr-vocabulary|curriculum-content)\.json$/.test(path)))).then(()=>self.skipWaiting())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const names=await caches.keys(),data=await caches.open(DATA_CACHE);
 for(const name of names.filter(n=>n.startsWith('cihang-cloud-')&&n!==CACHE)){
  try{const old=await caches.open(name);for(const request of await old.keys()){if(isData(new URL(request.url).pathname)&&!await data.match(request)){const response=await old.match(request);if(response)await data.put(request,response);}}await caches.delete(name);}catch{/* Keep the old cache if migration cannot finish. */}
 }
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url),data=isData(u.pathname);
 if(event.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||!data&&u.pathname!=='/'&&!SHELL.some(path=>new URL(path,location.origin).pathname===u.pathname))return;
 const update=()=>fetch(event.request).then(response=>{
  if(response.ok&&!response.redirected){const copy=response.clone(),writing=caches.open(data?DATA_CACHE:CACHE).then(cache=>cache.put(event.request,copy)).catch(()=>{});event.waitUntil?.(writing);}
  return response;
 });
 event.respondWith((async()=>{
  if(data){const cached=await caches.match(event.request);if(cached){event.waitUntil?.(update().catch(()=>{}));return cached;}}
  try{return await update();}catch{return await caches.match(event.request)||Response.error();}
 })());
});
