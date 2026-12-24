export function validChinese(value,word=''){
 return typeof value==='string'&&value.length<=6000&&/[\u3400-\u9fff]/u.test(value)&&!/(?:MYMEMORY WARNING|QUERY LENGTH LIMIT|quota|INVALID LANGUAGE|TOO MANY REQUESTS)/i.test(value)&&value.trim().toLowerCase()!==word.toLowerCase();
}
export async function onlineLookup(word,{fetchImpl=fetch,timeoutMs=5500}={}){
 const providers=[
  {source:'Google 在线翻译（参考释义）',url:'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q='+encodeURIComponent(word),read:body=>Array.isArray(body?.[0])?body[0].map(part=>part?.[0]??'').join(''):''},
  {source:'MyMemory 在线翻译（参考释义）',url:'https://api.mymemory.translated.net/get?q='+encodeURIComponent(word)+'&langpair=en%7Czh-CN',read:body=>body?.responseStatus===200&&!body.quotaFinished?body.responseData?.translatedText:''},
 ];
 const controllers=providers.map(()=>new AbortController());
 try{
  return await Promise.any(providers.map(async(provider,i)=>{
   const timer=setTimeout(()=>controllers[i].abort(),timeoutMs);
   try{
    const response=await fetchImpl(provider.url,{signal:controllers[i].signal});
    if(!response.ok)throw Error('服务暂不可用');
    const zh=provider.read(await response.json());
    if(!validChinese(zh,word))throw Error('没有有效中文释义');
    return {zh:zh.trim(),ipa:'',source:provider.source};
   }finally{clearTimeout(timer);}
  }));
 }catch{throw Error('暂未查到有效释义，请核对拼写后重试，或手动填写释义后收藏');}
 finally{controllers.forEach(c=>c.abort());}
}
