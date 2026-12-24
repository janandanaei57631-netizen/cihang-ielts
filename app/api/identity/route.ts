import { getChatGPTUser } from '../../chatgpt-auth';
export const dynamic = 'force-dynamic';
export async function GET() {
  const user=await getChatGPTUser();
  return Response.json(user ? { userId:user.userId, displayName:user.displayName, email:user.email } : { error:'请先登录 ChatGPT 账号' }, { status:user?200:401, headers:{ 'Cache-Control':'no-store' }});
}
