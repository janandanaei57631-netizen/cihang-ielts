import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {canonicalQuizAttempt,closeQuizSession} from '../../../../lib/quiz-session.js';
import {readQuizProgress,saveQuizAttempt} from '../../../../lib/wordbook-quiz.js';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(!env.BUCKET)return json({error:'测验记录暂时无法连接'},503);
 try{return json({accountKey:user.userId,progress:await readQuizProgress(env.BUCKET,user.userId)});}catch{return json({error:'测验记录暂时无法读取，可继续练习'},503);}
}
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请求格式错误'},415);
 if(!env.BUCKET)return json({error:'测验记录暂时无法连接，请保留页面后重试'},503);
 let input;
 try{
  const reader=request.body?.getReader();if(!reader)return json({error:'没有测验记录'},400);
  const parts:Uint8Array[]=[];let size=0;
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>1000000){await reader.cancel();return json({error:'测验记录过大'},413);}parts.push(part.value);}
  const bytes=new Uint8Array(size);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length;}input=JSON.parse(new TextDecoder().decode(bytes));
 }catch{return json({error:'测验记录内容无效'},400);}
 if(input?.accountKey&&input.accountKey!==user.userId)return json({error:'登录账号已改变，请重新打开页面后再保存'},409);
 try{const canonical=env.DB?await canonicalQuizAttempt(env.DB,env.BUCKET,user.userId,input):input;const progress=await saveQuizAttempt(env.BUCKET,user.userId,canonical);if(env.DB&&input.requireCloudDraft)await closeQuizSession(env.DB,env.BUCKET,user.userId,input.id);return json({accountKey:user.userId,progress});}catch(error){const message=error instanceof Error?error.message:'测验记录未保存，请重试';return json({error:message},/先同步/.test(message)?428:/格式|完成时间无效|同一轮不能/.test(message)?400:503);}
}
