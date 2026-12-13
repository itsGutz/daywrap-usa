import type { APIRoute } from 'astro';
// Serves article images stored in R2.
export const GET: APIRoute = async ({ locals, params }) => {
  const key = params.key ?? '';
  if (!/^[a-z0-9/_.-]{1,200}$/i.test(key) || key.includes('..')) return new Response('Not found', { status: 404 });
  const bucket = locals.runtime.env.MEDIA;
  if (!bucket) return new Response('Not found', { status: 404 });
  const obj = await bucket.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('etag', obj.httpEtag);
  h.set('cache-control', 'public, max-age=31536000, immutable');
  return new Response(obj.body, { headers: h });
};
