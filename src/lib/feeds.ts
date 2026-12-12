import type { ArticleRow } from './db';
import { parseDb } from './time';

const x = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export function rss(origin: string, title: string, link: string, items: ArticleRow[]) {
  const body = items.map((a) => `<item><title>${x(a.headline)}</title><link>${origin}/news/${x(a.slug)}</link><guid isPermaLink="true">${origin}/news/${x(a.slug)}</guid><description>${x(a.summary)}</description><category>${x(a.category_name)}</category><pubDate>${parseDb(a.published_at)?.toUTCString()}</pubDate></item>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${x(title)}</title><link>${origin}${link}</link><description>America's News. Your Daily Wrap.</description><language>en-us</language><atom:link href="${origin}${link === '/' ? '/rss.xml' : `/rss${link}.xml`}" rel="self" type="application/rss+xml"/>${body}</channel></rss>`,
    { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
export const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?>${body}`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
export { x as xmlEscape };
