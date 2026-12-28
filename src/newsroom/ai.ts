import { jsonrepair } from 'jsonrepair';

// Provider-independent AI layer: provider selection, cheap/strong model routing,
// automatic fallback, retries, request caching, token + cost tracking, and hard
// daily/monthly spending limits. API keys are Worker secrets and never reach the browser.

export type Tier = 'cheap' | 'strong';
export type ProviderId = 'anthropic' | 'openai' | 'gemini' | 'groq' | 'openrouter';

export interface AiRequest { agent: string; tier: Tier; system: string; prompt: string; maxTokens?: number; json?: boolean; cacheKey?: string; validate?: (text: string) => void }
export interface AiResult { text: string; provider: ProviderId; model: string; inputTokens: number; outputTokens: number; costUsd: number; cached: boolean }

export class BudgetExceeded extends Error {}
export class NoProvider extends Error {}

/** Defaults. Model names and prices are editable in Admin → Settings (keys ai_models / ai_prices). */
export const DEFAULT_MODELS: Record<ProviderId, Record<Tier, string>> = {
  anthropic: { cheap: 'claude-haiku-5-5', strong: 'claude-sonnet-5-5' },
  openai: { cheap: '', strong: '' },
  gemini: { cheap: '', strong: '' },
  groq: { cheap: '', strong: '' },
  openrouter: { cheap: '', strong: '' },
};
/** USD per million tokens [input, output]. Unknown models use a deliberately high price so budgets err on the safe side. */
export const DEFAULT_PRICES: Record<string, [number, number]> = {
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'claude-opus-5-5': [4, 20],
  '*': [5, 25],
};
const KEY_NAME: Record<ProviderId, string> = {
  anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY', groq: 'GROQ_API_KEY', openrouter: 'OPENROUTER_API_KEY',
};
const ORDER: ProviderId[] = ['anthropic', 'openai', 'gemini', 'groq', 'openrouter'];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keyOf = (env: Env, p: ProviderId) => ((env as unknown as Record<string, string | undefined>)[KEY_NAME[p]] ?? '').trim();
export const configuredProviders = (env: Env) => ORDER.filter((p) => keyOf(env, p));

async function sha(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function spend(env: Env) {
  const r = await env.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN created_at >= date('now') THEN cost_usd END),0) AS day,
            COALESCE(SUM(CASE WHEN created_at >= date('now','start of month') THEN cost_usd END),0) AS month
     FROM ai_usage WHERE created_at >= date('now','start of month')`).first<{ day: number; month: number }>();
  return { day: r?.day ?? 0, month: r?.month ?? 0 };
}

interface Settings { ai_provider_primary?: string; ai_daily_budget_usd?: string; ai_monthly_budget_usd?: string; ai_models?: string; ai_prices?: string; automation_master?: string }

export function makeAi(env: Env, s: Settings, fetcher: typeof fetch = fetch) {
  let models = DEFAULT_MODELS, prices = DEFAULT_PRICES;
  try { if (s.ai_models) models = { ...DEFAULT_MODELS, ...JSON.parse(s.ai_models) }; } catch {}
  try { if (s.ai_prices) prices = { ...DEFAULT_PRICES, ...JSON.parse(s.ai_prices) }; } catch {}
  const daily = Number(s.ai_daily_budget_usd ?? 5), monthly = Number(s.ai_monthly_budget_usd ?? 100);
  const primary = (ORDER.includes(s.ai_provider_primary as ProviderId) ? s.ai_provider_primary : 'anthropic') as ProviderId;
  const chain = [primary, ...ORDER.filter((p) => p !== primary)].filter((p) => keyOf(env, p) && models[p]?.cheap && models[p]?.strong);
  const price = (m: string) => prices[m] ?? prices['*'];

  async function callOnce(p: ProviderId, model: string, req: AiRequest): Promise<{ text: string; inTok: number; outTok: number }> {
    const key = keyOf(env, p);
    const max = req.maxTokens ?? 2000;
    let res: Response;
    if (p === 'anthropic') {
      res = await fetcher('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: max, system: req.system, messages: [{ role: 'user', content: req.prompt }] }),
      });
      const j = (await res.json()) as { content?: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number }; error?: { message: string } };
      if (!res.ok) throw Object.assign(new Error(`anthropic ${res.status}: ${j.error?.message ?? ''}`), { status: res.status });
      return { text: (j.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join(''), inTok: j.usage?.input_tokens ?? 0, outTok: j.usage?.output_tokens ?? 0 };
    }
    if (p === 'gemini') {
      res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: req.system }] }, contents: [{ role: 'user', parts: [{ text: req.prompt }] }], generationConfig: { maxOutputTokens: max, ...(req.json && { responseMimeType: 'application/json' }) } }),
      });
      const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { promptTokenCount: number; candidatesTokenCount: number }; error?: { message: string } };
      if (!res.ok) throw Object.assign(new Error(`gemini ${res.status}: ${j.error?.message ?? ''}`), { status: res.status });
      return { text: j.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '').join('') ?? '', inTok: j.usageMetadata?.promptTokenCount ?? 0, outTok: j.usageMetadata?.candidatesTokenCount ?? 0 };
    }
    const base = { openai: 'https://api.openai.com/v1', groq: 'https://api.groq.com/openai/v1', openrouter: 'https://openrouter.ai/api/v1' }[p];
    res = await fetcher(`${base}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: max, messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.prompt }], ...(req.json && { response_format: { type: 'json_object' } }) }),
    });
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number }; error?: { message: string } };
    if (!res.ok) throw Object.assign(new Error(`${p} ${res.status}: ${j.error?.message ?? ''}`), { status: res.status });
    return { text: j.choices?.[0]?.message?.content ?? '', inTok: j.usage?.prompt_tokens ?? 0, outTok: j.usage?.completion_tokens ?? 0 };
  }

  return {
    available: chain.length > 0,
    chain,
    async run(req: AiRequest): Promise<AiResult> {
      if (!chain.length) throw new NoProvider('No AI provider has both an API key and model names configured.');
      // Request cache (KV): identical prompts within 6 hours are not paid for twice.
      const ck = req.cacheKey ?? `ai:${await sha(`${req.tier}|${req.system}|${req.prompt}`)}`;
      const hit = await env.SESSION.get(ck);
      if (hit) {
        const h = JSON.parse(hit) as AiResult;
        try { req.validate?.(h.text); return { ...h, cached: true, costUsd: 0 }; }
        catch { await env.SESSION.delete(ck); } // never reuse a reply that can't be used
      }

      const sp = await spend(env);
      if (sp.day >= daily) throw new BudgetExceeded(`Daily AI budget reached ($${sp.day.toFixed(2)} of $${daily}).`);
      if (sp.month >= monthly) throw new BudgetExceeded(`Monthly AI budget reached ($${sp.month.toFixed(2)} of $${monthly}).`);

      let lastErr: unknown;
      for (const p of chain) {
        const model = models[p][req.tier];
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const r = await callOnce(p, model, attempt ? { ...req, prompt: `${req.prompt}\n\nIMPORTANT: your previous reply was not valid JSON. Reply with ONE valid JSON object only; escape every double quote inside strings as \\".` } : req);
            const [pi, po] = price(model);
            const cost = (r.inTok * pi + r.outTok * po) / 1e6;
            await env.DB.prepare(`INSERT INTO ai_usage (provider,model,agent,input_tokens,output_tokens,cost_usd) VALUES (?,?,?,?,?,?)`)
              .bind(p, model, req.agent, r.inTok, r.outTok, cost).run();
            const out: AiResult = { text: r.text, provider: p, model, inputTokens: r.inTok, outputTokens: r.outTok, costUsd: cost, cached: false };
            try { req.validate?.(r.text); }
            catch (ve) { lastErr = ve; if (attempt < 1) continue; break; } // one paid retry for a malformed reply, then give up on this provider
            await env.SESSION.put(ck, JSON.stringify(out), { expirationTtl: 6 * 3600 });
            return out;
          } catch (e) {
            lastErr = e;
            const st = (e as { status?: number }).status ?? 0;
            if (st === 401 || st === 403 || st === 400 || st === 404) break; // bad key/model/request: try next provider
            await sleep(500 * 2 ** attempt);
          }
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('All AI providers failed.');
    },
  };
}
export type Ai = ReturnType<typeof makeAi>;

/** Pulls the first JSON object out of a model reply (models sometimes wrap JSON in prose or code fences). */
export function parseJson<T>(text: string): T {
  const t = text.replace(/```(?:json)?/g, '');
  const s = t.indexOf('{'), e = t.lastIndexOf('}');
  if (s < 0 || e <= s) throw new Error('AI reply contained no JSON object');
  const body = t.slice(s, e + 1);
  try { return JSON.parse(body) as T; }
  catch { return JSON.parse(jsonrepair(body)) as T; } // fixes unescaped quotes, trailing commas, etc.
}
