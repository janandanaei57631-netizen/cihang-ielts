import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {readVocabularyPage,saveVocabulary,readVocabularyRequest} from '../../../../lib/reader-vocabulary.js';
import {readRandomLearning} from '../../../../lib/random-learning.js';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(!env.BUCKET)return json({error:'阅读词本暂时无法连接'},503);
 const cursor=new URL(request.url).searchParams.get('cursor');if(cursor&&cursor.length>4096)return json({error:'分页无效，请刷新重试'},400);
 try{const page=await readVocabularyPage(env.BUCKET,user.userId,cursor);if(!cursor)page.documents.push(...(await readRandomLearning(env.BUCKET,user.userId)).documents);return json({...page,accountKey:user.userId});}catch{return json({error:'搜词收藏暂时无法读取，请刷新重试'},503);}
}
export async function POST(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
 if(!env.BUCKET)return json({error:'阅读词本暂时无法连接'},503);
 let body;try{body=await readVocabularyRequest(request);}catch{return json({error:'提交内容无效或过长'},400);}
 if(body?.accountKey&&body.accountKey!==user.userId)return json({error:'登录账号已改变，请重新打开页面'},409);
 try{return json({accountKey:user.userId,document:await saveVocabulary(env.BUCKET,user.userId,body)});}catch(error){return json({error:error instanceof Error?error.message:'收藏暂时未能保存，请重试'},error instanceof Error&&'status' in error&&error.status===409?409:/请输入|请填写|过长|过大|格式/.test(error instanceof Error?error.message:'')?400:503);}
}
