import {getChatGPTUser,chatGPTSignInPath} from '../chatgpt-auth';
import {loginRecoveryHTML} from '../../lib/login-recovery.js';
export const dynamic='force-dynamic';
export async function GET(request:Request){const user=await getChatGPTUser();return new Response(loginRecoveryHTML({origin:new URL(request.url).origin,signedIn:!!user,signInPath:chatGPTSignInPath('/login-help')}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});}
