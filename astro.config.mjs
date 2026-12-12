// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: process.env.SITE_URL || 'https://daywrapusa.com',
  output: 'server',
  adapter: cloudflare({
    platformProxy: { enabled: true },
    imageService: 'passthrough',
    workerEntryPoint: { path: 'src/worker.ts' },
  }),
  security: { checkOrigin: true },
  // Cast: Tailwind's plugin types target a newer Vite than Astro 5 bundles; runtime is compatible.
  vite: { plugins: [/** @type {any} */ (tailwindcss())] },
});
