import type { APIRoute } from 'astro';
import { destroySession, postedForm } from '../../lib/auth';
export const POST: APIRoute = async ({ request, locals, cookies, redirect }) => {
  if (await postedForm(request, locals.user)) await destroySession(locals.runtime.env, cookies);
  return redirect('/admin/login');
};
