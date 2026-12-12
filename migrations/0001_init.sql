-- DayWrap USA — core schema
PRAGMA foreign_keys = ON;

-- Desks group sections (e.g. "Money" holds Banking, Taxes and IRS ...)
CREATE TABLE desks (
  slug        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  position    INTEGER NOT NULL DEFAULT 0,
  enabled     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE categories (
  slug        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  desk_slug   TEXT NOT NULL REFERENCES desks(slug) ON UPDATE CASCADE,
  description TEXT,
  position    INTEGER NOT NULL DEFAULT 0,
  enabled     INTEGER NOT NULL DEFAULT 1,
  daily_limit INTEGER NOT NULL DEFAULT 10,        -- per-section publishing ceiling
  merged_into TEXT REFERENCES categories(slug)    -- set when an admin merges sections
);

CREATE TABLE states (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  abbr TEXT NOT NULL UNIQUE
);

CREATE TABLE cities (
  slug       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  state_slug TEXT REFERENCES states(slug)
);

-- Source registry with licensing information (spec §13)
CREATE TABLE sources (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  name             TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('rss','api','government','official','licensed')),
  url              TEXT NOT NULL,
  categories       TEXT,                 -- comma-separated category slugs
  license          TEXT NOT NULL,        -- e.g. 'US public domain', 'API terms: attribution required'
  commercial_use   INTEGER NOT NULL DEFAULT 0,
  attribution      TEXT,
  redistribution   TEXT,
  rate_limit       TEXT,
  trust_level      INTEGER NOT NULL DEFAULT 3 CHECK (trust_level BETWEEN 1 AND 5),
  enabled          INTEGER NOT NULL DEFAULT 0,
  last_checked_at  TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Raw discovered items: untrusted external data, never rendered as HTML
CREATE TABLE discoveries (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id     INTEGER REFERENCES sources(id),
  url           TEXT NOT NULL,
  url_hash      TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  summary       TEXT,
  published_at  TEXT,
  retrieved_at  TEXT NOT NULL DEFAULT (datetime('now')),
  cluster_key   TEXT,
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','clustered','used','discarded'))
);
CREATE INDEX idx_discoveries_status ON discoveries(status, retrieved_at);

CREATE TABLE articles (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  slug            TEXT NOT NULL UNIQUE,
  headline        TEXT NOT NULL,
  summary         TEXT NOT NULL,
  body_md         TEXT NOT NULL,            -- Markdown, sanitized on render
  key_takeaways   TEXT,                     -- JSON array of strings
  category_slug   TEXT NOT NULL REFERENCES categories(slug) ON UPDATE CASCADE,
  state_slug      TEXT REFERENCES states(slug),
  image_key       TEXT,                     -- R2 key
  image_alt       TEXT,
  image_credit    TEXT,
  image_is_ai     INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','fact_check','review','scheduled','published','rejected','archived')),
  risk_level      TEXT NOT NULL DEFAULT 'high' CHECK (risk_level IN ('low','medium','high')),
  verification    TEXT,                     -- JSON: fact-check report
  is_breaking     INTEGER NOT NULL DEFAULT 0,
  is_featured     INTEGER NOT NULL DEFAULT 0,
  is_editors_pick INTEGER NOT NULL DEFAULT 0,
  is_sponsored    INTEGER NOT NULL DEFAULT 0,
  ai_assisted     INTEGER NOT NULL DEFAULT 1,
  author_label    TEXT NOT NULL DEFAULT 'DayWrap USA Newsroom',
  meta_title      TEXT,
  meta_description TEXT,
  keywords        TEXT,
  views           INTEGER NOT NULL DEFAULT 0,
  scheduled_for   TEXT,
  published_at    TEXT,
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_articles_pub ON articles(status, published_at DESC);
CREATE INDEX idx_articles_cat ON articles(category_slug, status, published_at DESC);
CREATE INDEX idx_articles_state ON articles(state_slug, status, published_at DESC);

CREATE TABLE article_sources (
  article_id    INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  url           TEXT NOT NULL,
  title         TEXT NOT NULL,
  publisher     TEXT,
  published_at  TEXT,
  retrieved_at  TEXT NOT NULL,
  PRIMARY KEY (article_id, url)
);

CREATE TABLE corrections (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id  INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  note        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pages (
  slug       TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body_md    TEXT NOT NULL,
  is_draft   INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE subscribers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  lists         TEXT NOT NULL DEFAULT 'morning,evening',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','unsubscribed')),
  confirm_token TEXT,
  unsub_token   TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at  TEXT
);

-- Key/value settings (master switch, agent toggles, limits ...)
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------- administration ----------
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('owner','admin','editor','viewer')),
  password_hash TEXT NOT NULL,
  totp_secret   TEXT,
  totp_enabled  INTEGER NOT NULL DEFAULT 0,
  disabled      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf        TEXT NOT NULL,
  ip          TEXT,
  user_agent  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL
);

CREATE TABLE login_attempts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ip         TEXT NOT NULL,
  email      TEXT,
  success    INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_login_attempts ON login_attempts(ip, created_at);

CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor      TEXT NOT NULL,            -- 'user:<id>', 'agent:<name>', 'system'
  action     TEXT NOT NULL,
  target     TEXT,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_time ON audit_log(created_at DESC);

-- Newsroom job tracking (every pipeline stage logs here)
CREATE TABLE jobs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed','skipped')),
  attempts    INTEGER NOT NULL DEFAULT 0,
  payload     TEXT,
  error       TEXT,
  started_at  TEXT,
  finished_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_jobs_status ON jobs(status, created_at);

-- AI usage and spend tracking (spec §12)
CREATE TABLE ai_usage (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  provider      TEXT NOT NULL,
  model         TEXT NOT NULL,
  agent         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd      REAL NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_ai_usage_time ON ai_usage(created_at);
