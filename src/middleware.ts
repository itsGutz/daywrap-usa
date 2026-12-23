import { defineMiddleware } from 'astro:middleware';
import { readSession } from './lib/auth';

// Content Security Policy. Ad networks (AdSense etc.) are added here when monetization is switched on.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://i.ytimg.com",
  "frame-src https://www.youtube-nocookie.com",
  "connect-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|curl|wget|python|httpclient/i;

/** Counts a page view: aggregated per day/path/country/source. No cookies, no IP, no personal data. */
function countView(env: Env, req: Request, url: URL) {
  const ua = req.headers.get('user-agent') ?? '';
  if (!ua || BOT.test(ua)) return null;
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const country = ((req as unknown as { cf?: { country?: string } }).cf?.country ?? '??').slice(0, 2);
  let source = 'direct';
  try {
    const ref = new URL(req.headers.get('referer') ?? '');
    source = ref.host === url.host ? 'internal' : ref.host.replace(/^www\./, '').slice(0, 80);
  } catch {}
  return env.DB.prepare(`INSERT INTO pageviews (day,path,country,source,views) VALUES (?,?,?,?,1)
    ON CONFLICT(day,path,country,source) DO UPDATE SET views=views+1`).bind(day, url.pathname.slice(0, 200), country, source).run();
}

const PUBLIC_ADMIN = new Set(['/admin/login', '/admin/setup']);

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { pathname } = ctx.url;
  const env = ctx.locals.runtime.env;

  if (pathname.startsWith('/admin')) {
    ctx.locals.user = await readSession(env, ctx.cookies);
    const u = ctx.locals.user;
    if (!PUBLIC_ADMIN.has(pathname)) {
      if (!u) return ctx.redirect('/admin/login');
      // Two-factor authentication is mandatory for every administrator.
      if (!u.totp_enabled && pathname !== '/admin/2fa' && pathname !== '/admin/logout') return ctx.redirect('/admin/2fa');
    }
  }

  const res = await next();
  const h = res.headers;
  h.set('Content-Security-Policy', CSP);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'DENY');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (pathname.startsWith('/admin')) {
    h.set('Cache-Control', 'no-store');
    h.set('X-Robots-Tag', 'noindex, nofollow');
  } else if (ctx.request.method === 'GET' && res.status === 200 && (h.get('content-type') ?? '').includes('text/html') && !pathname.startsWith('/api')) {
    const p = countView(env, ctx.request, ctx.url);
    if (p) ctx.locals.runtime.ctx.waitUntil(p.catch(() => {}));
  }
  if (!pathname.startsWith('/admin') && !h.has('Cache-Control') && ctx.request.method === 'GET') {
    // Short edge cache for public pages; news pages stay fresh.
    h.set('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
  }
  return res;
});
