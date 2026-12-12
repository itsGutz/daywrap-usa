import type { APIRoute } from 'astro';
import { db } from '../lib/db';
import { xml, xmlEscape as x } from '../lib/feeds';
import { parseDb } from '../lib/time';
// Google News sitemap: articles from the last 48 hours only.
export const GET: APIRoute = async ({ locals, site, url }) => {
  const o = (site ?? url).origin;
  const arts = await db(locals.runtime.env).sitemapArticles(48);
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${arts.map((a) =>
    `<url><loc>${o}/news/${x(a.slug)}</loc><news:news><news:publication><news:name>DayWrap USA</news:name><news:language>en</news:language></news:publication><news:publication_date>${parseDb(a.published_at)!.toISOString()}</news:publication_date><news:title>${x(a.headline)}</news:title></news:news></url>`).join('')}</urlset>`);
};
