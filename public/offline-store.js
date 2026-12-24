const requestResult=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error??Error('设备存储读取失败'));});
export function createOfflineStore({indexedDB=globalThis.indexedDB,storage,name='cihang-offline-v1'}={}){
 try{storage??=globalThis.localStorage;}catch{}
 let opening=null,backend='opening';const prefix=name+':',key=(account,kind,id)=>[account,kind,id].map(encodeURIComponent).join(':');
 const fallbackRead=k=>{try{const text=storage?.getItem(prefix+k);return text?JSON.parse(text):null;}catch{return null;}};
 const latest=(a,b)=>(a?.writtenAt??0)>=(b?.writtenAt??0)?a??b:b;
 function fallbackRows(account,kind){const rows=[];for(let i=0;i<(storage?.length??0);i++){const name=storage.key(i);if(!name?.startsWith(prefix))continue;try{const row=JSON.parse(storage.getItem(name));if(row.account===account&&row.kind===kind)rows.push(row);}catch{}}return rows;}
 async function database(){
  if(!opening)opening=new Promise(resolve=>{if(!indexedDB){backend='localStorage';resolve(null);return;}let request,settled=false,timer;const fallback=()=>{if(settled)return;settled=true;clearTimeout(timer);backend='localStorage';resolve(null);};try{request=indexedDB.open(name,1);}catch{fallback();return;}
   request.onupgradeneeded=()=>{const store=request.result.createObjectStore('records',{keyPath:'key'});store.createIndex('account','account');};
   request.onsuccess=()=>{if(settled){request.result.close();return;}settled=true;clearTimeout(timer);backend='IndexedDB';request.result.onversionchange=()=>{request.result.close();opening=null;};resolve(request.result);};request.onerror=fallback;request.onblocked=fallback;timer=setTimeout(fallback,3000);
  });return opening;
 }
 async function transaction(mode,action){const db=await database();if(!db)return action(null);return new Promise((resolve,reject)=>{const tx=db.transaction('records',mode),store=tx.objectStore('records');let value;tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error??Error('设备存储失败，内容未确认保存'));tx.onabort=()=>reject(tx.error??Error('设备存储被中断，内容未确认保存'));Promise.resolve(action(store)).then(result=>{value=result;},error=>{try{tx.abort();}catch{}reject(error);});});}
 function rowFor(account,kind,id,value){return {key:key(account,kind,id),account,kind,id,value,writtenAt:Date.now()};}
 return {get backend(){return backend;},async get(account,kind,id){if(!account)return null;return transaction('readonly',async store=>{const k=key(account,kind,id),fallback=fallbackRead(k),row=store?await requestResult(store.get(k)):null;return latest(row,fallback)?.value??null;});},
  async put(account,kind,id,value){if(!account)throw Error('请先连接账号再暂存');return transaction('readwrite',async store=>{const row=rowFor(account,kind,id,value);if(store)await requestResult(store.put(row));else{if(!storage)throw Error('设备无法暂存，请保持联网后重试');storage.setItem(prefix+row.key,JSON.stringify(row));}return value;});},
  async putMany(account,kind,rows){if(!account)throw Error('请先连接账号再暂存');return transaction('readwrite',async store=>{const records=rows.map(({id,value})=>rowFor(account,kind,id,value));if(store)await Promise.all(records.map(row=>requestResult(store.put(row))));else{if(!storage)throw Error('设备无法暂存');for(const row of records)storage.setItem(prefix+row.key,JSON.stringify(row));}});},
  async remove(account,kind,id){if(!account)return;await transaction('readwrite',async store=>{if(store)await requestResult(store.delete(key(account,kind,id)));});storage?.removeItem(prefix+key(account,kind,id));},
  async list(account,kind){if(!account)return [];return transaction('readonly',async store=>{const combined=new Map(fallbackRows(account,kind).map(row=>[row.key,row]));if(store)for(const row of await requestResult(store.index('account').getAll(account)))if(row.kind===kind)combined.set(row.key,latest(row,combined.get(row.key)));return [...combined.values()].map(row=>({id:row.id,value:row.value}));});},
  async close(){const db=await database();db?.close();opening=null;}
 };
}
