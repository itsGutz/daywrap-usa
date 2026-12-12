// Custom Worker entry: serves the Astro site (fetch) and runs the newsroom on
// Cloudflare Cron Triggers (scheduled). Runs 24/7 in Cloudflare's cloud —
// the owner's computer does not need to be on.
import type { SSRManifest } from 'astro';
import { App } from 'astro/app';
import { handle } from '@astrojs/cloudflare/handler';
import { runScheduled } from './newsroom/scheduler';

export function createExports(manifest: SSRManifest) {
  const app = new App(manifest);
  return {
    default: {
      async fetch(request, env, ctx) {
        // Two copies of workers-types (ours and the adapter's) differ slightly; the objects are identical at runtime.
        return handle(manifest, app, request as never, env as never, ctx as never) as unknown as Response;
      },
      async scheduled(controller, env, ctx) {
        ctx.waitUntil(runScheduled(env, new Date(controller.scheduledTime)));
      },
    } satisfies ExportedHandler<Env>,
  };
}
