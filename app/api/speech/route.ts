import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {MICROSOFT_VOICES} from '../../../public/microsoft-voices.js';
import {synthesizeEdge} from '../../../lib/edge-tts.js';
import {fetchPronunciation} from '../../../lib/pronunciation.js';
import {prepareSpeechText} from '../../../public/speech-language.js';
import {userPrefix} from '../../../lib/cloud-assets.js';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const inflight=new Map<string,Promise<{audio:Uint8Array;provider:string}>>();
let edgeUnavailableUntil=0;
const audioHeaders={'Content-Type':'audio/mpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};

export async function GET(){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 return json({provider:'Microsoft Natural',voices:MICROSOFT_VOICES});
}
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录后朗读'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请求格式不正确'},415);
 let input;
 try{
  const reader=request.body?.getReader();if(!reader)return json({error:'没有朗读内容'},400);
  const parts:Uint8Array[]=[];let size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>12000){await reader.cancel();return json({error:'内容过长，请分段朗读'},413);}parts.push(part.value);}
  const bytes=new Uint8Array(size);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length;}input=JSON.parse(new TextDecoder().decode(bytes));
 }catch{return json({error:'朗读内容无效'},400);}
 const text=typeof input?.text==='string'?input.text.trim():'';
 if(!text||text.length>2400)return json({error:'请选择不超过 2400 字符的朗读内容'},400);
 const voice=MICROSOFT_VOICES.find(v=>v.shortName===input.voice);if(!voice)return json({error:'请选择列表中的微软声音'},400);
 if(voice.lang.startsWith('en')){const prepared=prepareSpeechText(text,'en');if(prepared.error)return json({error:prepared.error},400);}
 try{
  const prefix=await userPrefix(user.userId),hash=await userPrefix(voice.shortName+'\n'+text),key='speech/v1/'+prefix+'/'+hash+'.mp3';
  // Optional cache and quota storage must not make all pronunciation fail.
  try{const cached=await env.BUCKET?.get(key);if(cached)return new Response(cached.body,{headers:{...audioHeaders,'X-Speech-Cache':'hit','X-Speech-Provider':encodeURIComponent(cached.customMetadata?.provider??'Microsoft Natural')}});}catch{}
  if(env.DB)try{
   const period=Math.floor(Date.now()/60000),limit=await env.DB.prepare('INSERT INTO speech_requests(user_id,period,requests) VALUES(?,?,1) ON CONFLICT(user_id) DO UPDATE SET period=excluded.period,requests=CASE WHEN speech_requests.period=excluded.period THEN speech_requests.requests+1 ELSE 1 END WHERE speech_requests.period<>excluded.period OR speech_requests.requests<60 RETURNING requests').bind(user.userId,period).first();
   if(!limit)return json({error:'朗读请求较多，请稍等一分钟后再试'},429);
  }catch{}
  let pending=inflight.get(key);
  if(!pending){
   pending=(async()=>{
    let result;
    try{if(Date.now()<edgeUnavailableUntil)throw Error('Switch to backup');result={audio:await synthesizeEdge(text,voice.shortName,{timeoutMs:5000}),provider:'Microsoft Natural'};}
    catch{edgeUnavailableUntil=Date.now()+60000;if(text.length>180)throw Error('Please use device speech');result=await fetchPronunciation(text,voice.lang);}
    try{await env.BUCKET?.put(key,result.audio,{httpMetadata:{contentType:'audio/mpeg'},customMetadata:{provider:result.provider}});}catch{}
    return result;
   })();
   inflight.set(key,pending);pending.finally(()=>{if(inflight.get(key)===pending)inflight.delete(key);}).catch(()=>{});
  }
  const result=await pending;
  return new Response(new Uint8Array(result.audio).buffer,{headers:{...audioHeaders,'X-Speech-Cache':'miss','X-Speech-Provider':encodeURIComponent(result.provider)}});
 }catch{return json({error:'在线声音暂时不可用，正在自动切换设备声音'},502);}
}
