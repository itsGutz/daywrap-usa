# DayWrap USA

**America's News. Your Daily Wrap.** An AI-assisted news website that runs 24/7 on Cloudflare, so your computer never needs to stay on.

YouTube: [youtube.com/@daywrapusa](https://youtube.com/@daywrapusa)

## What is built so far

| Part | Status |
|---|---|
| Public site: homepage, 63 sections in 13 desks, 50 state pages, city pages, article pages, search with filters, light and dark mode | ✅ Session 1 |
| SEO: canonical URLs, Open Graph tags, NewsArticle, Breadcrumb and Organization structured data, sitemap, Google News sitemap, RSS feeds (site, per section, per state), robots.txt, ads.txt | ✅ Session 1 |
| Admin: owner setup, sign-in with required two-factor codes, roles, master switch, emergency stop, agent switches, publishing and budget settings, review queue, job and audit logs | ✅ Session 1 |
| Security: hashed passwords, server-side sessions, CSRF and origin checks, login rate limiting, Content Security Policy, secure headers, escaped output | ✅ Session 1 |
| Newsroom engine: AI provider layer with budgets and fallback, source scanning, duplicate detection, writer, quote/number checks, fact checker, risk routing, publisher, admin tools for sources, articles, sections and corrections | ✅ Session 2 |
| YouTube: latest channel videos on the homepage, a Video page and watch pages (no API key needed) | ✅ |
| Analytics: cookie-free page views per day, top pages and sections, countries, US share, traffic sources, published/blocked articles, AI spend | ✅ |
| Newsletter sending, social posting, Search Console, ad slots with consent, custom domain | Next |

The site shows **no sample or invented stories**. Pages show a short empty state until real, verified articles are published. Live data panels (stocks, crypto, scores, weather) say "Not connected" until an authorized provider is added.

## Going live (one-time, about 10 minutes)

You only do this once. After that, every change pushed to GitHub goes live automatically.

### 1. Copy your Cloudflare account ID
1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com).
2. Open **Workers & Pages** from the left menu. (Opening it once also sets up your free `workers.dev` address.)
3. On the right side of that page, find **Account ID** and copy it.

### 2. Create a Cloudflare API token
1. Click your profile icon (top right) → **My Profile** → **API Tokens** → **Create Token**.
2. Next to **Edit Cloudflare Workers**, click **Use template**.
3. Under **Permissions**, click **Add more** and add: **Account → D1 → Edit**.
4. Under **Account Resources**, choose your account. Click **Continue to summary** → **Create Token**.
5. Copy the token. Cloudflare shows it only once.

### 3. Add three secrets in GitHub
In this repository: **Settings → Secrets and variables → Actions → New repository secret**. Add:

| Name | Value |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | the Account ID from step 1 |
| `CLOUDFLARE_API_TOKEN` | the token from step 2 |
| `SETUP_TOKEN` | any long password you make up (20+ characters). You will type it once to create your admin account. |

### 4. Deploy
Go to **Actions → Build and deploy → Run workflow**. When it turns green, your site is at
`https://daywrap-usa.<your-subdomain>.workers.dev` (the address is shown in the deploy log and under Workers & Pages).

The first deploy creates the database and session store in your Cloudflare account automatically. (Image storage on R2 is added in Session 2.)

### 5. Create your admin account
Open `/admin/setup` on your site, enter the `SETUP_TOKEN`, your name, email and a password. Then scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password or Authy). After that, the setup page locks itself permanently.

### 6. Your own domain (later)
Workers & Pages → `daywrap-usa` → **Settings → Domains & Routes → Add → Custom domain**. Then update `SITE_URL` (see below) so links and sitemaps use it.

## Turning on the newsroom

1. **Add an AI key.** Create a key at [console.anthropic.com](https://console.anthropic.com) (add a few dollars of credit). In GitHub add it as the secret `ANTHROPIC_API_KEY`, then re-run **Actions → Build and deploy**. The deploy copies it to Cloudflare. Never paste keys anywhere else.
2. **Enable sources.** Admin → **Sources**. Only RSS/API sources are read. Check each source's terms before enabling it.
3. **Switch on agents.** Admin → Dashboard → AI agents: at least *Chief Editor*, *News Researcher*, *News Writer* and *Fact Checker*. Add *Publisher* only when you want low-risk stories to go live without you.
4. **Try it.** Press **Run once now**. The result appears at the top; new stories wait under **Articles → Waiting for review**.
5. **Automate.** Turn on the master switch. The newsroom then runs at your chosen interval, 24/7.

Safety rules enforced in code: quotes must appear word-for-word in a source; every number must appear in a source; the fact checker must pass every claim; political, election, crime, health, disaster and single-source stories always wait for a human; daily article ceilings and AI spending limits are hard stops.

**Cloudflare plan note:** the free Workers plan allows 10 ms of CPU per run. The newsroom keeps each run small (3 sources, 1 story), but if runs show "exceeded resource limits", the Workers Paid plan ($5/month) removes the problem.

## For developers

```bash
npm install
cp .dev.vars.example .dev.vars        # local secrets
npm run db:migrate:local              # create the local database
npm run preview                       # build and run on http://localhost:8787
npm test                              # newsroom safety tests (all network mocked)
```

- Stack: Astro 5 (server rendering) · TypeScript · Tailwind CSS 4 · Cloudflare Workers, D1, KV, R2 and Cron Triggers.
- `src/worker.ts` is the Worker entry: `fetch` serves the site, `scheduled` runs the newsroom every 5 minutes (it does nothing unless the admin master switch is on and the chosen interval has passed).
- Database changes go in a new numbered file in `migrations/`. Never edit an applied migration.
- The starting sections, states, cities, sources and pages come from `scripts/gen-seed.mjs`. After launch, manage them in the admin.
- `SITE_URL` (an environment variable at build time) sets the canonical domain. Default: `https://daywrapusa.com`.
- AI keys: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`. Claude works out of the box; other providers need model names in the `ai_models` setting.
- Secrets are never stored in the code. Add API keys with `npx wrangler secret put NAME` or in the Cloudflare dashboard.

## Editorial rules built into the code
- Nothing is published without passing verification; sensitive stories always go to the human review queue.
- No invented quotes, interviews, statistics, staff or contact details.
- AI-generated images are labeled and never presented as photographs of real events.
- Every article lists its sources with publication and retrieval times, plus an AI-assistance disclosure.
- Daily article numbers are ceilings, never quotas.
