import { vocabularyHtml } from './vocabulary-html';
import { getChatGPTUser, chatGPTSignInPath } from './chatgpt-auth';
import {loginRecoveryHTML} from '../lib/login-recovery.js';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return new Response(loginRecoveryHTML({origin:new URL(request.url).origin,signInPath:chatGPTSignInPath('/login-help')}),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  return new Response(vocabularyHtml, { headers: {
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'strict-origin-when-cross-origin',
  }});
}
