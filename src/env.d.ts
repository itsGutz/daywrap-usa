/// <reference types="astro/client" />

interface Env {
  DB: D1Database;
  SESSION: KVNamespace;
  MEDIA?: R2Bucket; // added in Session 2
  ASSETS: Fetcher;
  SITE_NAME: string;
  SITE_TZ: string;
  YOUTUBE_CHANNEL: string;
  SETUP_TOKEN?: string;
  // Added in Session 2 as secrets: ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY,
  // GROQ_API_KEY, OPENROUTER_API_KEY, YOUTUBE_API_KEY, EMAIL_API_KEY
}

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {
    user?: import('./lib/auth').SessionUser;
  }
}
