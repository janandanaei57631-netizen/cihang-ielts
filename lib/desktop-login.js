// Desktop access is delegated only after the existing Sites browser identity
// authorizes it. No OpenAI password, OAuth token or browser cookie is transferred.
export const COOKIE_NAME = import.meta.env?.DEV ? 'cihang-desktop-local' : '__Host-cihang-desktop';
export const GRANT_LIFETIME = 30 * 86400 * 1000;
const HANDOFF_LIFETIME = 10 * 60 * 1000;
const opaque = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
export function validateHandoff(value) {
  if (!value || !['id', 'challenge', 'state'].every(key => opaque(value[key]))) throw Error('登录请求无效，请从词航桌面版重新开始。');
  return { id: value.id, challenge: value.challenge, state: value.state };
}
export async function digest(value) {
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function authorizeDesktop(db, handoff, user, now = Date.now()) {
  const { id, challenge, state } = validateHandoff(handoff);
  if (!user?.userId || !user?.email) throw Error('请先在浏览器登录 ChatGPT。');
  const identity = JSON.stringify({ userId: user.userId, displayName: user.displayName, email: user.email, fullName: user.fullName ?? null });
  const result = await db.batch([
    db.prepare('DELETE FROM desktop_handoffs WHERE expires_at < ?').bind(now),
    db.prepare('DELETE FROM desktop_grants WHERE expires_at < ?').bind(now),
    db.prepare('INSERT OR IGNORE INTO desktop_handoffs (id,challenge,state,user_json,expires_at) VALUES (?,?,?,?,?)').bind(id, challenge, state, identity, now + HANDOFF_LIFETIME),
  ]);
  if (result[2].meta.changes !== 1) throw Error('这个请求已经确认，请回到词航桌面版。');
  return { callback: `cihang-ielts://desktop-login?id=${id}&state=${state}` };
}
export async function exchangeDesktop(db, input, now = Date.now()) {
  if (!input || !['id', 'state', 'verifier', 'token'].every(key => opaque(input[key]))) return { status: 400, error: '登录请求无效。' };
  const row = await db.prepare('SELECT challenge,state,expires_at,consumed_token_hash FROM desktop_handoffs WHERE id=?').bind(input.id).first();
  if (!row) return { status: 202 };
  if (row.expires_at <= now) return { status: 410, error: '本次登录已过期，请重新开始。' };
  const challenge = await digest(input.verifier), tokenHash = await digest(input.token);
  if (row.challenge !== challenge || row.state !== input.state) return { status: 403, error: '登录请求不匹配。' };
  // The same app can retry a lost response, without issuing a second grant.
  if (row.consumed_token_hash) {
    if (row.consumed_token_hash !== tokenHash) return { status: 410, error: '登录请求已使用。' };
    const grant = await db.prepare('SELECT expires_at FROM desktop_grants WHERE token_hash=? AND expires_at>?').bind(tokenHash, now).first();
    return grant ? { status: 200, expiresAt: grant.expires_at } : { status: 410, error: '登录已结束。' };
  }
  const expiresAt = now + GRANT_LIFETIME;
  const results = await db.batch([
    db.prepare('INSERT INTO desktop_grants (token_hash,user_json,expires_at) SELECT ?,user_json,? FROM desktop_handoffs WHERE id=? AND challenge=? AND state=? AND expires_at>? AND consumed_token_hash IS NULL').bind(tokenHash, expiresAt, input.id, challenge, input.state, now),
    db.prepare('UPDATE desktop_handoffs SET consumed_token_hash=? WHERE id=? AND challenge=? AND state=? AND expires_at>? AND consumed_token_hash IS NULL').bind(tokenHash, input.id, challenge, input.state, now),
  ]);
  if (results[0].meta.changes !== 1 || results[1].meta.changes !== 1) return { status: 410, error: '登录请求已使用。' };
  return { status: 200, expiresAt };
}
export function cookieToken(cookieHeader) {
  const values = (cookieHeader ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith(COOKIE_NAME + '='));
  if (values.length !== 1) return null;
  const token = values[0].slice(COOKIE_NAME.length + 1);
  return opaque(token) ? token : null;
}
export async function readDesktopUser(db, token, now = Date.now()) {
  if (!db || !opaque(token)) return null;
  const row = await db.prepare('SELECT user_json FROM desktop_grants WHERE token_hash=? AND expires_at>?').bind(await digest(token), now).first();
  if (!row) return null;
  return JSON.parse(row.user_json);
}
export async function revokeDesktop(db, token) {
  if (db && opaque(token)) await db.prepare('DELETE FROM desktop_grants WHERE token_hash=?').bind(await digest(token)).run();
}
export function grantCookie(token, maxAge = 30 * 86400) {
  return `${COOKIE_NAME}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${import.meta.env?.DEV ? '' : '; Secure'}`;
}
