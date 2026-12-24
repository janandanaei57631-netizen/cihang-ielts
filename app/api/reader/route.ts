import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { validateReadingDocument, countWords } from '../../../public/reader-engine.js';
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
const validId = (id: string) => /^[a-zA-Z0-9-]{10,80}$/.test(id);
export async function GET(request: Request) {
  const user = await getChatGPTUser(); if (!user) return json({ error: '请先登录' }, 401);
  if (!env.BUCKET) return json({ error: '云端文档暂时无法连接' }, 503);
  const prefix = `reader/${encodeURIComponent(user.userId)}/`, id = new URL(request.url).searchParams.get('id');
  if (id) {
    if (!validId(id)) return json({ error: '文档编号无效' }, 400);
    const file = await env.BUCKET.get(prefix + id + '.json');
    if (!file) return json({ error: '文档不存在或已删除' }, 404);
    return json({ document: await file.json(), etag: file.etag });
  }
  const listOptions = { prefix, include: ['customMetadata'], limit: 200 };
  const listed = await env.BUCKET.list(listOptions);
  const documents = listed.objects.map(o => ({ id: o.key.slice(prefix.length, -5), title: o.customMetadata?.title ?? '未命名阅读', words: Number(o.customMetadata?.words ?? 0), saved: Number(o.customMetadata?.saved ?? 0), format: o.customMetadata?.format ?? '', updatedAt: o.uploaded.toISOString() })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return json({ documents, truncated: listed.truncated });
}
export async function POST(request: Request) {
  const user = await getChatGPTUser(); if (!user) return json({ error: '请先登录' }, 401);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: '请求来源不匹配' }, 403);
  if (!env.BUCKET) return json({ error: '云端文档暂时无法连接' }, 503);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: '请选择 JSON 请求' }, 415);
  try {
    const reader = request.body?.getReader(); if (!reader) return json({ error: '没有文档内容' }, 400);
    const chunks: Uint8Array[] = []; let size = 0;
    for (;;) { const next = await reader.read(); if (next.done) break; size += next.value.byteLength; if (size > 3000000) { await reader.cancel(); return json({ error: '内容过大，请按章节导入' }, 413); } chunks.push(next.value); }
    const bytes = new Uint8Array(size); let at = 0; for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
    const body = JSON.parse(new TextDecoder().decode(bytes)), document = validateReadingDocument(body.document);
    const key = `reader/${encodeURIComponent(user.userId)}/${document.id}.json`;
    const file = await env.BUCKET.put(key, JSON.stringify({ ...document, updatedAt: new Date().toISOString() }), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { title: document.title, words: String(countWords(document.text)), saved: String(document.saved.length), format: document.format },
      onlyIf: body.etag ? { etagMatches: String(body.etag) } : { etagDoesNotMatch: '*' },
    });
    if (!file) return json({ error: '另一台设备已更新此文档。请先导出当前阅读笔记，再重新打开云端文档。' }, 409);
    return json({ etag: file.etag, id: document.id });
  } catch (error) { return json({ error: error instanceof Error ? error.message : '保存失败，请重试' }, 400); }
}
export async function DELETE(request: Request) {
  const user = await getChatGPTUser(); if (!user) return json({ error: '请先登录' }, 401);
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: '请求来源不匹配' }, 403);
  if (!env.BUCKET) return json({ error: '云端文档暂时无法连接' }, 503);
  const id = new URL(request.url).searchParams.get('id') ?? ''; if (!validId(id)) return json({ error: '文档编号无效' }, 400);
  await env.BUCKET.delete(`reader/${encodeURIComponent(user.userId)}/${id}.json`);
  return json({ deleted: true });
}
