import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import bank from '../../../../public/random-lessons.json';
import {addRandomLearning} from '../../../../lib/random-learning.js';
import {readVocabularyRequest} from '../../../../lib/reader-vocabulary.js';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);if(!env.BUCKET)return json({error:'词本暂时未连接，请重试'},503);let body;try{body=await readVocabularyRequest(request);}catch{return json({error:'请求无效'},400);}if(body.accountKey!==user.userId)return json({error:'账号已改变，请重新打开页面'},409);try{return json({accountKey:user.userId,...await addRandomLearning(env.BUCKET,user.userId,bank.entries,{action:body.action})});}catch(error){return json({error:error instanceof Error?error.message:'随机学习尚未保存，请重试'},error instanceof Error&&'status'in error&&error.status===400?400:503);}}
