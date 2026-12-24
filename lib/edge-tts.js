import {EDGE_CLIENT,edgeToken} from '../public/edge-token.js';

export const EDGE_VERSION='143.0.3650.75';
export const EDGE_HEADERS={
 'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
 'Accept-Language':'en-US,en;q=0.9',
 'Origin':'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold'
};
export async function edgeConnectionURL(now=Date.now()){
 const url=new URL('https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1');
 url.searchParams.set('TrustedClientToken',EDGE_CLIENT);
 url.searchParams.set('Sec-MS-GEC',await edgeToken(now));
 url.searchParams.set('Sec-MS-GEC-Version','2-'+EDGE_VERSION);
 url.searchParams.set('ConnectionId',crypto.randomUUID().replaceAll('-',''));
 return url.href;
}
const xml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function edgeMessages(text,voice){
 if(typeof text!=='string'||!text.trim()||text.length>2400)throw Error('请选择不超过 2400 字符的朗读内容');
 if(!/^(en-US|en-GB|zh-CN)-[A-Za-z]+Neural$/.test(voice))throw Error('声音无效');
 const stamp=new Date().toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) (.*) GMT$/, '$1 $3 $2 $4 $5 GMT+0000 (Coordinated Universal Time)'),id=crypto.randomUUID().replaceAll('-','');
 const config={context:{synthesis:{audio:{metadataoptions:{sentenceBoundaryEnabled:false,wordBoundaryEnabled:false},outputFormat:'audio-24khz-48kbitrate-mono-mp3'}}}};
 const ssml=`<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${voice.slice(0,5)}'><voice name='${voice}'><prosody pitch='+0Hz' rate='+0%' volume='+0%'>${xml(text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g,' '))}</prosody></voice></speak>`;
 return [`Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\nX-Timestamp:${stamp}\r\n\r\n${JSON.stringify(config)}`,`Content-Type:application/ssml+xml\r\nPath:ssml\r\nX-RequestId:${id}\r\nX-Timestamp:${stamp}Z\r\n\r\n${ssml}`];
}
export function audioFrame(bytes){
 if(bytes.byteLength<2)throw Error('音频帧不完整');
 const n=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint16(0);
 if(n+2>bytes.byteLength)throw Error('音频帧不完整');
 const headers=new TextDecoder().decode(bytes.subarray(2,n+2));
 return /(?:^|\r\n)Path: ?audio(?:\r\n|$)/i.test(headers)?bytes.slice(n+2):null;
}
export async function synthesizeEdge(text,voice,{fetchImpl=fetch,timeoutMs=25000}={}){
 const messages=edgeMessages(text,voice);
 const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),timeoutMs);
 let ws;
 try{
  const response=await fetchImpl(await edgeConnectionURL(),{headers:{...EDGE_HEADERS,Upgrade:'websocket',Cookie:'muid='+crypto.randomUUID().replaceAll('-','').toUpperCase()+';'},signal:controller.signal});
  if(response.status!==101||!response.webSocket)throw Error('微软语音暂时无法连接');
  ws=response.webSocket;
  return await new Promise((resolve,reject)=>{
   const frames=[];let size=0,settled=false,ended=false,tail=Promise.resolve();
   const finish=error=>{if(settled)return;settled=true;try{ws.close(1000);}catch{};if(error){reject(error);return;}if(!size){reject(Error('微软没有返回音频'));return;}const audio=new Uint8Array(size);let at=0;for(const frame of frames){audio.set(frame,at);at+=frame.length;}resolve(audio);};
   controller.signal.addEventListener('abort',()=>finish(Error('微软语音连接超时，请重试')),{once:true});
   ws.addEventListener('message',event=>{
    if(settled)return;
    if(typeof event.data==='string'){if(/(?:^|\r\n)Path: ?turn.end(?:\r\n|$)/i.test(event.data)){ended=true;tail.then(()=>finish()).catch(()=>finish(Error('微软音频读取失败')));}return;}
    tail=tail.then(async()=>{if(settled)return;const bytes=event.data instanceof Blob?new Uint8Array(await event.data.arrayBuffer()):event.data instanceof ArrayBuffer?new Uint8Array(event.data):new Uint8Array(event.data.buffer,event.data.byteOffset,event.data.byteLength);const frame=audioFrame(bytes);if(frame?.length){size+=frame.length;if(size>4_000_000)throw Error('音频过大，请分段朗读');frames.push(frame);}});
    tail.catch(()=>finish(Error('微软音频读取失败')));
   });
   ws.addEventListener('error',()=>finish(Error('微软语音连接中断，请重试')));
   ws.addEventListener('close',()=>{if(!settled)tail.then(()=>finish(ended?undefined:Error('微软语音未完成，请重试'))).catch(()=>finish(Error('微软音频读取失败')));});
   ws.accept();for(const message of messages)ws.send(message);
  });
 }finally{clearTimeout(deadline);try{ws?.close(1000);}catch{}}
}
