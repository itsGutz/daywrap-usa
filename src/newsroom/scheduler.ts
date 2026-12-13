// Newsroom scheduler. Cron fires every 5 minutes; a run happens only when the
// master switch is on and the admin-chosen interval (5/15/30/60 min) has passed.
// Every run is recorded in `jobs`; failures land in `audit_log` too.
import { db } from '../lib/db';
import { runPipeline } from './pipeline';

export async function runScheduled(env: Env, at: Date) {
  const d = db(env);
  const s = await d.settings();
  if (s.automation_master !== 'on') return; // master switch off or emergency stop
  const interval = Math.max(5, Number(s.scan_interval_min || 15));
  const last = s.last_scan_at ? Date.parse(s.last_scan_at) : 0;
  if (at.getTime() - last < interval * 60_000 - 30_000) return; // not due yet
  await d.setSetting('last_scan_at', at.toISOString());
  await runJob(env, 'scan');
}

/** Runs the pipeline once and records it. Used by the cron and the admin "Run now" button. */
export async function runJob(env: Env, kind: 'scan' | 'manual_run') {
  const d = db(env);
  // Prevent overlapping runs (a run older than 10 minutes is considered dead).
  const running = await d.raw.prepare(`SELECT id FROM jobs WHERE status='running' AND started_at > datetime('now','-10 minutes') LIMIT 1`).first();
  if (running) return { status: 'skipped', note: 'Another run is still in progress.' };
  await d.raw.prepare(`UPDATE jobs SET status='failed', error='Timed out', finished_at=datetime('now') WHERE status='running'`).run();
  const job = await d.raw.prepare(`INSERT INTO jobs (kind,status,started_at,attempts) VALUES (?,'running',datetime('now'),1) RETURNING id`).bind(kind).first<{ id: number }>();
  try {
    const result = await runPipeline(env);
    await d.raw.prepare(`UPDATE jobs SET status=?, payload=?, error=?, finished_at=datetime('now') WHERE id=?`)
      .bind(result.status, JSON.stringify(result), result.errors.length ? result.errors.join(' | ').slice(0, 1000) : null, job!.id).run();
    return result;
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 1000);
    await d.raw.prepare(`UPDATE jobs SET status='failed', error=?, finished_at=datetime('now') WHERE id=?`).bind(msg, job!.id).run();
    await d.audit('system', 'job_failed', `job:${job!.id}`, msg.slice(0, 300));
    return { status: 'failed', note: msg };
  }
}
