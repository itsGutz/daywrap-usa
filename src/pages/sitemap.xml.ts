import type { APIRoute } from 'astro';
import { db } from '../lib/db';
import { xml, xmlEscape as x } from '../lib/feeds';
import { parseDb } from '../lib/time';
export const GET: APIRoute = async ({ locals, site, url }) => {
  const d = db(locals.runtime.env);
  const o = (site ?? url).origin;
  const [desks, cats, states, cities, pages, arts] = await Promise.all([d.desks(), d.categories(), d.states(), d.cities(), d.pages(), d.sitemapArticles()]);
  const u = (p: string, lm?: string | null) => `<url><loc>${o}${x(p)}</loc>${lm ? `<lastmod>${parseDb(lm)!.toISOString()}</lastmod>` : ''}</url>`;
  const urls = ['/', '/latest', '/states', '/sections', '/videos', ...desks.map((k) => `/desk/${k.slug}`), ...cats.map((c) => `/section/${c.slug}`),
    ...states.map((s) => `/state/${s.slug}`), ...cities.map((c) => `/city/${c.slug}`), ...pages.map((p) => `/${p.slug}`)].map((p) => u(p));
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}${arts.map((a) => u(`/news/${a.slug}`, a.updated_at)).join('')}</urlset>`);
};
