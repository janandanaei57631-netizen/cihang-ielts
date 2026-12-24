import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../../chatgpt-auth';
import {readQuizSession,saveQuizSession,listQuizSessions} from '../../../../../lib/quiz-session.js';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(!env.DB||!env.BUCKET)return json({error:'草稿同步暂未连接，本机答案会保留'},503);
 const parameters=new URL(request.url).searchParams,id=parameters.get('session'),revision=Number(parameters.get('revision'));const knownRevision=parameters.has('revision')&&Number.isSafeInteger(revision)&&revision>0?revision:null;if(id&&!/^[a-f0-9-]{36}$/i.test(id))return json({error:'测验编号无效'},400);
 try{return json({accountKey:user.userId,...await readQuizSession(env.DB,env.BUCKET,user.userId,id,{knownRevision}),sessions:await listQuizSessions(env.DB,user.userId),serverTime:Date.now()});}catch{return json({error:'云端草稿暂时无法读取，本机答案会保留，请重试'},503);}
}
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请求格式错误'},415);
 if(!env.DB||!env.BUCKET)return json({error:'草稿同步暂未连接，本机答案会保留'},503);
 let input;
 try{const reader=request.body?.getReader();if(!reader)throw Error('empty');const parts:Uint8Array[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>8000000){await reader.cancel();return json({error:'草稿内容过大'},413);}parts.push(part.value);}const bytes=new Uint8Array(size);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length;}input=JSON.parse(new TextDecoder().decode(bytes));}catch{return json({error:'草稿内容无效'},400);}
 if(input?.accountKey!==user.userId)return json({error:'登录账号已改变，请重新打开页面；本机草稿仍保留'},409);
 try{return json({accountKey:user.userId,...await saveQuizSession(env.DB,env.BUCKET,user.userId,input.draft),serverTime:Date.now()});}catch(error){return json({error:error instanceof Error?error.message:'草稿同步失败，本机答案仍保留'},error instanceof Error&&'status' in error&&typeof error.status==='number'?error.status:400);}
}
