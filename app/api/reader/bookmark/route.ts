import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {readVocabularyRequest} from '../../../../lib/reader-vocabulary.js';
import {saveReaderBookmark} from '../../../../lib/reader-bookmark.js';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);if(!env.BUCKET)return json({error:'收藏暂时未连接'},503);try{const body=await readVocabularyRequest(request);if(body.accountKey!==user.userId)return json({error:'账号已改变，摘录仍保留在原账号本机队列'},409);return json({accountKey:user.userId,...await saveReaderBookmark(env.BUCKET,user.userId,body)});}catch(error){return json({error:error instanceof Error?error.message:'摘录未保存'},error instanceof Error&&'status'in error&&typeof error.status==='number'?error.status:/格式无效|编号不匹配|内容无效/.test(error instanceof Error?error.message:'')?400:503);}}
