import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { freshState, applyOperation, validateOperation } from '../../../public/engine.js';
import { commitOperations, readState, stateTag, matchesStateTag } from '../../../lib/sync-server.js';
import {automaticSnapshot} from '../../../lib/cloud-assets.js';
export const dynamic='force-dynamic';
const response=(data:unknown,status=200)=>{const headers:Record<string,string>={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};const snapshot=data as {accountKey?:string;revision?:number};if(snapshot.accountKey&&typeof snapshot.revision==='number')headers.ETag=stateTag(snapshot.accountKey,snapshot.revision);return Response.json(data,{status,headers});};
export async function GET(request:Request){
  const user=await getChatGPTUser();if(!user)return response({error:'请先登录'},401);
  if(!env.DB)return response({error:'云端数据库尚未连接'},503);
  const meta=await env.DB.prepare('SELECT revision FROM learner_state WHERE user_id=?').bind(user.userId).first<{revision:number}>();
  if(meta&&matchesStateTag(request.headers.get('if-none-match'),stateTag(user.userId,meta.revision)))return new Response(null,{status:304,headers:{'Cache-Control':'no-store','ETag':stateTag(user.userId,meta.revision)}});
  return response({...(await readState(env.DB,user.userId,freshState)),accountKey:user.userId});
}
export async function POST(request:Request){
  const user=await getChatGPTUser();if(!user)return response({error:'请先登录'},401);
  if(request.headers.get('origin')!==new URL(request.url).origin)return response({error:'请求来源不匹配'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'请选择 JSON 请求'},415);
  if(!env.DB)return response({error:'云端数据库尚未连接'},503);
  try{
    const text=await request.text();if(text.length>8_000_000)return response({error:'同步内容过大'},413);
    const body=JSON.parse(text);
    if(body.accountKey!==user.userId)return response({error:'登录账号已改变，请重新打开 App'},403);
    if(!Array.isArray(body.events)||body.events.length<1||body.events.length>25)return response({error:'同步批次无效'},400);
    const events=body.events.map(validateOperation);
    for(const event of events){if(event.type==='restore')return response({error:'请从云端恢复版本入口操作'},400);if(event.type==='speaking'){const clip=await env.DB.prepare('SELECT id FROM recordings WHERE user_id=? AND id=?').bind(user.userId,event.clipId).first();if(!clip)return response({error:'请先将录音上传到账号云端'},400);}}
    for(const event of events){if(event.type==='courseOutput'&&event.clipId){const clip=await env.DB.prepare('SELECT id FROM recordings WHERE user_id=? AND id=? AND task_id=?').bind(user.userId,event.clipId,event.unitId).first();if(!clip)return response({error:'该录音不属于当前账号或本单元'},400);}}
    const result=await commitOperations(env.DB,user.userId,events,freshState,applyOperation);const backup=await automaticSnapshot(env.DB,env.BUCKET,user.userId,result);return response({...result,accountKey:user.userId,snapshotWarning:backup&&'warning' in backup?backup.warning:null});
  }catch(error){return response({error:error instanceof Error?error.message:'同步失败'},400);}
}
