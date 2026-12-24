import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function harness({network=async()=>{throw Error('offline');},failWrites=false}={}){
 const script=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),listeners=new Map(),stores=new Map(),jobs=[];
 const nameOf=r=>new URL(typeof r==='string'?r:r.url,'https://study.test/').href;
 const caches={async open(name){if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);return {async addAll(paths){for(const path of paths)store.set(nameOf(path),new Response('cached module'));},async put(r,v){if(failWrites)throw Error('quota');store.set(nameOf(r),v.clone());},async match(r){return store.get(nameOf(r))?.clone();},async keys(){return [...store.keys()].map(url=>new Request(url));}};},async keys(){return [...stores.keys()];},async delete(name){return stores.delete(name);},async match(r){for(const store of stores.values()){const value=store.get(nameOf(r));if(value)return value.clone();}}};
 const self={addEventListener:(type,fn)=>listeners.set(type,fn),skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 vm.runInNewContext(script,{self,location:{origin:'https://study.test'},URL,caches,fetch:(...args)=>network(...args),Response});
 const dispatch=async type=>{let job;listeners.get(type)({waitUntil:p=>job=p});await job;};
 const request=path=>{let response;listeners.get('fetch')({request:new Request('https://study.test'+path),respondWith:p=>response=p,waitUntil:p=>jobs.push(p)});return response;};
 return {script,caches,stores,dispatch,request,jobs};
}
test('Installed offline assets cover all new application modules and downloads use the durable data cache',async()=>{
 const h=harness();await h.dispatch('install');const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.equal(app.match(/caches.open\('([^']+)'\)/)[1],h.script.match(/const DATA_CACHE='([^']+)'/)[1]);
 for(const file of ['settings-events.js','activity.js','cloud.js','course-ui.js','guided-home.js','local-speech.js','quiz-draft.js','request-json.js','reader-resources.js','wordbook-quiz-ui.js'])assert.equal((await h.request('/'+file))?.status,200,file+' must remain readable offline');
 assert.equal(h.request('/api/state'),undefined,'Account records must bypass static caches');assert.equal(h.request('/api/reader/quiz'),undefined);
});
test('Updating the service worker preserves downloaded dictionaries and learning materials',async()=>{
 const h=harness(),old=await h.caches.open('cihang-cloud-v21');await old.put('/dictionary/se.json',new Response('dictionary'));await old.put('/data/details-01.json',new Response('saved material'));await old.put('/app.js',new Response('old app'));
 await h.dispatch('install');await h.dispatch('activate');
 assert.equal(await (await h.request('/dictionary/se.json')).text(),'dictionary');assert.equal(await (await h.request('/data/details-01.json')).text(),'saved material');assert.ok(!h.stores.has('cihang-cloud-v21'));await Promise.all(h.jobs);
});
test('A cache quota error never discards a successful network response',async()=>{
 const h=harness({network:async()=>new Response('fresh word meaning'),failWrites:true});
 assert.equal(await (await h.request('/dictionary/se.json')).text(),'fresh word meaning');await Promise.all(h.jobs);
});
test('A failed cache migration retains the old offline material',async()=>{
 const h=harness({failWrites:true});h.stores.set('cihang-cloud-v21',new Map([['https://study.test/data/index.json',new Response('previous data')]]));
 await h.dispatch('activate');assert.ok(h.stores.has('cihang-cloud-v21'));assert.equal(await (await h.request('/data/index.json')).text(),'previous data');await Promise.all(h.jobs);
});
test('background cache writes remain valid after the foreground response body is consumed',async()=>{
 const h=harness({network:async()=>new Response('fresh data')}),open=h.caches.open;let release;
 h.caches.open=async name=>{await new Promise(resolve=>release=resolve);return open(name);};
 const response=await h.request('/dictionary/ab.json');assert.equal(await response.text(),'fresh data');release();await Promise.all(h.jobs);assert.equal(await (await h.caches.match('/dictionary/ab.json')).text(),'fresh data');
});
