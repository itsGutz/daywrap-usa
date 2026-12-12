import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site, url }) => {
  const o = (site ?? url).origin;
  return new Response(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /search\n\nSitemap: ${o}/sitemap.xml\nSitemap: ${o}/news-sitemap.xml\n`, { headers: { 'content-type': 'text/plain' } });
};
