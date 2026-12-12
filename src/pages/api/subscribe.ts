import type { APIRoute } from 'astro';
import { randomToken } from '../../lib/auth';

// Newsletter signup with double opt-in: the address is stored as "pending" and
// is never mailed anything except a confirmation request. Sending starts once an
// email service is configured (Session 3).
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
export const POST: APIRoute = async ({ request, locals }) => {
  const json = (status: number, message: string) => new Response(JSON.stringify({ message }), { status, headers: { 'content-type': 'application/json' } });
  const f = await request.formData();
  if (String(f.get('website') ?? '')) return json(200, 'Thanks!'); // honeypot
  const email = String(f.get('email') ?? '').trim().toLowerCase();
  if (!EMAIL.test(email)) return json(400, 'Please enter a valid email address.');
  const lists = f.getAll('lists').map(String).filter((l) => ['morning', 'evening', 'weekly'].includes(l));
  if (!lists.length) return json(400, 'Pick at least one newsletter.');
  const db = locals.runtime.env.DB;
  await db.prepare(
    `INSERT INTO subscribers (email,lists,confirm_token,unsub_token) VALUES (?,?,?,?)
     ON CONFLICT(email) DO UPDATE SET lists=excluded.lists WHERE subscribers.status<>'unsubscribed'`)
    .bind(email, lists.join(','), randomToken(), randomToken()).run();
  return json(200, "Thanks! You're on the list. We'll email you a confirmation link before you receive any newsletter.");
};
