import type { APIRoute } from 'astro';
import { db } from '../../lib/db';
import { rss } from '../../lib/feeds';
// /rss/<section>.xml and /rss/state-<state>.xml
export const GET: APIRoute = async ({ locals, site, url, params }) => {
  const d = db(locals.runtime.env);
  const slug = params.slug!;
  const origin = (site ?? url).origin;
  if (slug.startsWith('state-')) {
    const s = await d.state(slug.slice(6));
    if (!s) return new Response('Not found', { status: 404 });
    return rss(origin, `DayWrap USA — ${s.name}`, `/state/${s.slug}`, await d.byState(s.slug, 50));
  }
  const c = await d.category(slug);
  if (!c || !c.enabled) return new Response('Not found', { status: 404 });
  return rss(origin, `DayWrap USA — ${c.name}`, `/section/${c.slug}`, await d.byCategory(c.slug, 50));
};
