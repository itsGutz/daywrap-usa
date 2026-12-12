// Administrator authentication: PBKDF2 password hashing, TOTP two-factor codes,
// server-side sessions (only a hash of the token is stored), CSRF tokens and
// login rate limiting. Uses Web Crypto only, so it runs on Cloudflare Workers.

import type { AstroCookies } from 'astro';

export type Role = 'owner' | 'admin' | 'editor' | 'viewer';
export interface SessionUser { id: number; email: string; name: string; role: Role; totp_enabled: number; csrf: string }

const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomToken = (bytes = 32) => b64(crypto.getRandomValues(new Uint8Array(bytes))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]!);
export const sha256 = async (s: string) => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// ---------- passwords ----------
const ITER = 100_000; // Workers' PBKDF2 maximum
async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iter = ITER) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
}
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(password, salt))}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [alg, iter, salt, hash] = stored.split('$');
  if (alg !== 'pbkdf2') return false;
  return safeEqual(b64(await pbkdf2(password, unb64(salt), Number(iter))), hash);
}
export function passwordProblem(p: string) {
  if (p.length < 12) return 'Use at least 12 characters.';
  if (p.length > 256) return 'Password is too long.';
  if (!/[a-zA-Z]/.test(p) || !/[0-9\W]/.test(p)) return 'Mix letters with numbers or symbols.';
  return null;
}

// ---------- TOTP (RFC 6238, 30 s, 6 digits, SHA-1 for authenticator-app compatibility) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  let bits = '', out = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function b32decode(s: string) {
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) { const v = B32.indexOf(c); if (v < 0) continue; bits += v.toString(2).padStart(5, '0'); }
  const out = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}
async function hotp(secret: string, counter: number) {
  const key = await crypto.subtle.importKey('raw', b32decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new ArrayBuffer(8); const view = new DataView(msg);
  view.setUint32(0, Math.floor(counter / 2 ** 32)); view.setUint32(4, counter >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}
export async function verifyTotp(secret: string, code: string, now = Date.now()) {
  const c = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return false;
  const step = Math.floor(now / 30000);
  for (const d of [-1, 0, 1]) if (safeEqual(await hotp(secret, step + d), c)) return true;
  return false;
}
export const otpauthUrl = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent('DayWrap USA:' + email)}?secret=${secret}&issuer=${encodeURIComponent('DayWrap USA')}&algorithm=SHA1&digits=6&period=30`;

// ---------- sessions ----------
export const COOKIE = '__Host-dw_session';
const SESSION_HOURS = 12;

export async function createSession(env: Env, cookies: AstroCookies, userId: number, req: Request) {
  const token = randomToken();
  await env.DB.prepare(`INSERT INTO sessions (token_hash,user_id,csrf,ip,user_agent,expires_at) VALUES (?,?,?,?,?,datetime('now','+${SESSION_HOURS} hours'))`)
    .bind(await sha256(token), userId, randomToken(24), req.headers.get('cf-connecting-ip') ?? '', (req.headers.get('user-agent') ?? '').slice(0, 200)).run();
  await env.DB.prepare(`UPDATE users SET last_login_at=datetime('now') WHERE id=?`).bind(userId).run();
  cookies.set(COOKIE, token, { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: SESSION_HOURS * 3600 });
}

export async function readSession(env: Env, cookies: AstroCookies): Promise<SessionUser | undefined> {
  const token = cookies.get(COOKIE)?.value;
  if (!token) return;
  const row = await env.DB.prepare(
    `SELECT u.id,u.email,u.name,u.role,u.totp_enabled,s.csrf FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=? AND s.expires_at > datetime('now') AND u.disabled=0`).bind(await sha256(token)).first<SessionUser>();
  return row ?? undefined;
}

export async function destroySession(env: Env, cookies: AstroCookies) {
  const token = cookies.get(COOKIE)?.value;
  if (token) await env.DB.prepare(`DELETE FROM sessions WHERE token_hash=?`).bind(await sha256(token)).run();
  cookies.delete(COOKIE, { path: '/' });
}

// ---------- rate limiting ----------
export async function tooManyAttempts(env: Env, ip: string) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM login_attempts WHERE ip=? AND success=0 AND created_at > datetime('now','-15 minutes')`).bind(ip).first<{ n: number }>();
  return (r?.n ?? 0) >= 5;
}
export const recordAttempt = (env: Env, ip: string, email: string, success: boolean) =>
  env.DB.prepare(`INSERT INTO login_attempts (ip,email,success) VALUES (?,?,?)`).bind(ip, email.slice(0, 200), success ? 1 : 0).run();

// ---------- permissions ----------
const RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };
export const can = (u: SessionUser | undefined, need: Role) => !!u && RANK[u.role] >= RANK[need];

/** Reads a POSTed form and checks its CSRF token against the session. */
export async function postedForm(req: Request, user: SessionUser | undefined) {
  if (req.method !== 'POST' || !user) return null;
  const form = await req.formData();
  if (!safeEqual(String(form.get('csrf') ?? ''), user.csrf)) return null;
  return form;
}
