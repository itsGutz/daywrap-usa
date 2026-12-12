import type { APIRoute } from 'astro';
import { db } from '../lib/db';
// ads.txt content is managed in the admin dashboard (Settings → ads.txt).
export const GET: APIRoute = async ({ locals }) =>
  new Response((await db(locals.runtime.env).setting('ads_txt')) || '# No authorized sellers configured yet\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
