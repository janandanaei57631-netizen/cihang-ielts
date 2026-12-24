export async function fetchPronunciation(text,lang='en-US',{fetchImpl=fetch,timeoutMs=6000}={}){
 const english=lang.startsWith('en'),providers=[
  ...(english?[{name:'有道词典发音',url:'https://dict.youdao.com/dictvoice?audio='+encodeURIComponent(text)+'&type='+(lang==='en-GB'?'1':'2')+'&le=eng'}]:[]),
  {name:'Google 备用语音',url:'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl='+encodeURIComponent(lang)+'&q='+encodeURIComponent(text)},
 ];
 const controllers=providers.map(()=>new AbortController());
 try{
  return await Promise.any(providers.map(async(provider,i)=>{
   const timer=setTimeout(()=>controllers[i].abort(),timeoutMs);
   try{
    const response=await fetchImpl(provider.url,{signal:controllers[i].signal,headers:{'User-Agent':'Mozilla/5.0'}});
    if(!response.ok||!response.headers.get('content-type')?.startsWith('audio/'))throw Error('没有返回音频');
    const audio=new Uint8Array(await response.arrayBuffer());
    if(audio.length<128||audio.length>2000000)throw Error('音频无效');
    return {audio,provider:provider.name};
   }finally{clearTimeout(timer);}
  }));
 }catch{throw Error('在线发音暂不可用，将尝试设备声音');}
 finally{controllers.forEach(c=>c.abort());}
}
