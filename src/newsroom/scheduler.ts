// Newsroom scheduler. Session 1 ships the safe skeleton: it respects the master
// switch and the configured scan interval, and records every run in `jobs` and
// `audit_log`. Session 2 plugs the agent pipeline into `runPipeline`.
import { db } from '../lib/db';

export async function runScheduled(env: Env, at: Date) {
  const d = db(env);
  const s = await d.settings();
  if (s.automation_master !== 'on') return; // master switch off or emergency stop

  const interval = Math.max(5, Number(s.scan_interval_min || 15));
  const last = s.last_scan_at ? Date.parse(s.last_scan_at) : 0;
  if (at.getTime() - last < interval * 60_000 - 30_000) return; // not due yet

  const job = await d.raw.prepare(`INSERT INTO jobs (kind,status,started_at,attempts) VALUES ('scan','running',datetime('now'),1) RETURNING id`).first<{ id: number }>();
  await d.setSetting('last_scan_at', at.toISOString());
  try {
    const result = await runPipeline(env);
    await d.raw.prepare(`UPDATE jobs SET status=?, payload=?, finished_at=datetime('now') WHERE id=?`).bind(result.status, JSON.stringify(result), job!.id).run();
  } catch (e) {
    await d.raw.prepare(`UPDATE jobs SET status='failed', error=?, finished_at=datetime('now') WHERE id=?`).bind(String((e as Error)?.message ?? e).slice(0, 1000), job!.id).run();
    await d.audit('system', 'job_failed', `job:${job!.id}`, String(e).slice(0, 300));
  }
}

async function runPipeline(_env: Env): Promise<{ status: 'done' | 'skipped'; note: string }> {
  return { status: 'skipped', note: 'Agent pipeline arrives in Session 2. Nothing was fetched or published.' };
}
