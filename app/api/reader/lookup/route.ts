import {getChatGPTUser} from '../../../chatgpt-auth';
import {onlineLookup} from '../../../../lib/online-lookup.js';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(request:Request){
 if(!await getChatGPTUser())return json({error:'请先登录'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'请求来源不匹配'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请求格式错误'},415);
 let input;
 try{const raw=await request.text();if(raw.length>500)return json({error:'查询内容过长'},413);input=JSON.parse(raw);}catch{return json({error:'查询内容无效'},400);}
 const word=typeof input?.word==='string'?input.word.normalize('NFKC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' '):'';
 if(!/^[A-Za-z][A-Za-z' -]{0,119}$/.test(word))return json({error:'请输入英文单词或短语'},400);
 try{return json(await onlineLookup(word));}catch{return json({error:'暂未查到有效释义，请核对拼写后重试，或手动填写释义后收藏'},503);}
}
