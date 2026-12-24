import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {readWordbookPage} from '../../../../lib/reader-wordbook.js';
import {editArticleMeaning,readVocabularyRequest} from '../../../../lib/reader-vocabulary.js';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(!env.BUCKET)return json({error:'阅读词本暂时无法连接'},503);
 const cursor=new URL(request.url).searchParams.get('cursor');if(cursor&&cursor.length>4096)return json({error:'阅读词本分页无效，请刷新重试'},400);
 try{return json({...await readWordbookPage(env.BUCKET,user.userId,cursor),accountKey:user.userId});}catch{return json({error:'阅读词本暂时无法读取，请刷新重试'},503);}
}
export async function PATCH(request:Request){
 const user=await getChatGPTUser();if(!user)return json({error:'请先登录'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
 if(!env.BUCKET)return json({error:'阅读词本暂时无法连接'},503);
 let body;try{body=await readVocabularyRequest(request);}catch{return json({error:'提交内容无效或过长'},400);}
 if(body?.accountKey&&body.accountKey!==user.userId)return json({error:'登录账号已改变，请重新打开页面'},409);
 try{const result=await editArticleMeaning(env.BUCKET,user.userId,body);return json({...result,accountKey:user.userId},result.status??200);}catch(error){return json({error:error instanceof Error?error.message:'释义暂时未能保存，请重试'},400);}
}
