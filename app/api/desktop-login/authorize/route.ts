import {env} from 'cloudflare:workers';
import {getPlatformChatGPTUser} from '../../../chatgpt-auth';
import {authorizeDesktop} from '../../../../lib/desktop-login.js';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请求格式无效'},415);
  const user=await getPlatformChatGPTUser();if(!user)return json({error:'请先在浏览器登录 ChatGPT'},401);
  if(!env.DB)return json({error:'登录服务暂时不可用'},503);
  try{const text=await request.text();if(text.length>2000)return json({error:'请求过大'},413);return json(await authorizeDesktop(env.DB,JSON.parse(text),user));}
  catch(error){return json({error:error instanceof Error?error.message:'未能连接桌面版'},400);}
}
