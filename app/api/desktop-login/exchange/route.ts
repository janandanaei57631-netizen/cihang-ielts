import {env} from 'cloudflare:workers';
import {exchangeDesktop,grantCookie} from '../../../../lib/desktop-login.js';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  const headers:Record<string,string>={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const json=(data:unknown,status:number)=>Response.json(data,{status,headers});
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请求格式无效'},415);
  if(!env.DB)return json({error:'登录服务暂时不可用'},503);
  try{
    const text=await request.text();if(text.length>2000)return json({error:'请求过大'},413);
    const input=JSON.parse(text),result=await exchangeDesktop(env.DB,input);
    if(result.status===200)headers['Set-Cookie']=grantCookie(input.token,Math.max(0,Math.floor((result.expiresAt-Date.now())/1000)));
    return json({expiresAt:result.expiresAt,error:result.error,pending:result.status===202},result.status);
  }catch{return json({error:'登录服务暂时不可用'},503);}
}
