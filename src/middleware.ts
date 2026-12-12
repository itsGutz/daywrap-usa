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
  } else if (!h.has('Cache-Control') && ctx.request.method === 'GET') {
    // Short edge cache for public pages; news pages stay fresh.
    h.set('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
  }
  return res;
});
