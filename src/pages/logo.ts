import type { APIRoute } from 'astro';
// Serves the uploaded logo (PNG/JPEG/WebP only, stored in KV). Falls back to the default mark.
export const GET: APIRoute = async ({ locals, redirect }) => {
  const env = locals.runtime.env;
  const { value, metadata } = await env.SESSION.getWithMetadata<{ type: string }>('site:logo', 'arrayBuffer');
  if (!value || !metadata?.type) return redirect('/favicon.svg', 302);
  return new Response(value, { headers: { 'content-type': metadata.type, 'cache-control': 'public, max-age=86400', 'content-security-policy': "default-src 'none'", 'x-content-type-options': 'nosniff' } });
};
