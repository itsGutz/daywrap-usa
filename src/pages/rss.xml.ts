import type { APIRoute } from 'astro';
import { db } from '../lib/db';
import { rss } from '../lib/feeds';
export const GET: APIRoute = async ({ locals, site, url }) =>
  rss((site ?? url).origin, 'DayWrap USA — Latest', '/', await db(locals.runtime.env).latest(50));
