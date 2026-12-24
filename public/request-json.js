export async function requestJSON(url,options={},dependencies={}){
 const {timeoutMs=15000,retries=options.method&&options.method!=='GET'?0:1,fetchImpl=fetch}=dependencies;
 for(let attempt=0;;attempt++){
  const controller=new AbortController(),parent=options.signal,abort=()=>controller.abort(parent?.reason);let timedOut=false;
  parent?.addEventListener('abort',abort,{once:true});if(parent?.aborted)abort();
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
  try{
   const response=await fetchImpl(url,{...options,cache:'no-store',signal:controller.signal});
   let body;try{body=await response.json();}catch{throw Object.assign(Error('服务返回异常，请稍后重试'),{status:response.status});}
   if(!response.ok)throw Object.assign(Error(response.status===401?'登录已过期，请重新登录后重试':body?.error??'操作未完成，请重试'),{status:response.status});
   if(!body||typeof body!=='object')throw Error('服务返回内容无效，请重试');
   return body;
  }catch(error){
   if(parent?.aborted)throw Object.assign(Error('已取消'),{name:'AbortError'});
   if(attempt<retries&&(!error.status||[408,429,500,502,503,504].includes(error.status)))continue;
   if(timedOut)throw Error('连接超时，未确认保存成功的内容会保留，请重试');
   throw error;
  }finally{clearTimeout(timer);parent?.removeEventListener('abort',abort);}
 }
}
