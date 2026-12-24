import {env} from 'cloudflare:workers';
import {cookieToken,grantCookie,revokeDesktop} from '../../../../lib/desktop-login.js';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'请求来源不匹配'},{status:403});
  await revokeDesktop(env.DB,cookieToken(request.headers.get('cookie')));
  return Response.json({signedOut:true},{headers:{'Cache-Control':'no-store','Set-Cookie':grantCookie('',0)}});
}
