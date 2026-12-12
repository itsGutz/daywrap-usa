// Data access. All queries use bound parameters (no string-built SQL with user input).

export interface Desk { slug: string; name: string; position: number; enabled: number }
export interface Category { slug: string; name: string; desk_slug: string; description: string | null; position: number; enabled: number; daily_limit: number; merged_into: string | null }
export interface State { slug: string; name: string; abbr: string }
export interface City { slug: string; name: string; state_slug: string | null }
export interface ArticleRow {
  id: number; slug: string; headline: string; summary: string; body_md: string; key_takeaways: string | null;
  category_slug: string; category_name?: string; desk_slug?: string; state_slug: string | null;
  image_key: string | null; image_alt: string | null; image_credit: string | null; image_is_ai: number;
  status: string; risk_level: string; is_breaking: number; is_featured: number; is_editors_pick: number; is_sponsored: number;
  ai_assisted: number; author_label: string; meta_title: string | null; meta_description: string | null; keywords: string | null;
  views: number; published_at: string | null; updated_at: string; created_at: string;
}
export interface SourceLink { url: string; title: string; publisher: string | null; published_at: string | null; retrieved_at: string }

const CARD_COLS = `a.id,a.slug,a.headline,a.summary,a.category_slug,c.name AS category_name,c.desk_slug,a.state_slug,
  a.image_key,a.image_alt,a.image_is_ai,a.is_breaking,a.is_sponsored,a.views,a.published_at,a.updated_at`;
const PUB = `a.status='published'`;

export const db = (env: Env) => {
  const D = env.DB;
  const all = async <T>(sql: string, ...b: unknown[]) => (await D.prepare(sql).bind(...b).all<T>()).results;
  const one = <T>(sql: string, ...b: unknown[]) => D.prepare(sql).bind(...b).first<T>();

  return {
    raw: D,
    desks: () => all<Desk>(`SELECT * FROM desks WHERE enabled=1 ORDER BY position`),
    desk: (slug: string) => one<Desk>(`SELECT * FROM desks WHERE slug=? AND enabled=1`, slug),
    categories: () => all<Category>(`SELECT * FROM categories WHERE enabled=1 AND merged_into IS NULL ORDER BY position`),
    allCategories: () => all<Category>(`SELECT * FROM categories ORDER BY position`),
    category: (slug: string) => one<Category>(`SELECT * FROM categories WHERE slug=?`, slug),
    states: () => all<State>(`SELECT * FROM states ORDER BY name`),
    state: (slug: string) => one<State>(`SELECT * FROM states WHERE slug=?`, slug),
    cities: () => all<City>(`SELECT * FROM cities ORDER BY name`),
    city: (slug: string) => one<City & { state_name: string | null }>(`SELECT ci.*, s.name AS state_name FROM cities ci LEFT JOIN states s ON s.slug=ci.state_slug WHERE ci.slug=?`, slug),

    latest: (limit = 12, offset = 0) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} ORDER BY a.published_at DESC LIMIT ? OFFSET ?`, limit, offset),
    featured: () =>
      one<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} ORDER BY a.is_featured DESC, a.published_at DESC LIMIT 1`),
    breaking: () =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND a.is_breaking=1 AND a.published_at > datetime('now','-24 hours') ORDER BY a.published_at DESC LIMIT 8`),
    editorsPicks: (limit = 4) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND a.is_editors_pick=1 ORDER BY a.published_at DESC LIMIT ?`, limit),
    mostRead: (limit = 5) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND a.published_at > datetime('now','-7 days') ORDER BY a.views DESC LIMIT ?`, limit),
    trending: (limit = 5) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND a.published_at > datetime('now','-36 hours') ORDER BY (a.views * 1.0 / (1 + (julianday('now') - julianday(a.published_at)) * 24)) DESC LIMIT ?`, limit),
    byCategory: (slug: string, limit = 12, offset = 0) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND (a.category_slug=? OR c.merged_into=?) ORDER BY a.published_at DESC LIMIT ? OFFSET ?`, slug, slug, limit, offset),
    byDesk: (desk: string, limit = 12, offset = 0) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND c.desk_slug=? ORDER BY a.published_at DESC LIMIT ? OFFSET ?`, desk, limit, offset),
    byState: (slug: string, limit = 12, offset = 0) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND a.state_slug=? ORDER BY a.published_at DESC LIMIT ? OFFSET ?`, slug, limit, offset),
    related: (a: ArticleRow, limit = 3) =>
      all<ArticleRow>(`SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB} AND a.id<>? ORDER BY (a.category_slug=?) DESC, a.published_at DESC LIMIT ?`, a.id, a.category_slug, limit),
    search: (q: string, category: string, sinceHours: number, limit = 30) => {
      const like = `%${q.replace(/[%_\\]/g, (c) => '\\' + c)}%`;
      return all<ArticleRow>(
        `SELECT ${CARD_COLS} FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE ${PUB}
         AND (?='' OR a.headline LIKE ? ESCAPE '\\' OR a.summary LIKE ? ESCAPE '\\')
         AND (?='' OR a.category_slug=?)
         AND (?=0 OR a.published_at > datetime('now', '-' || ? || ' hours'))
         ORDER BY a.published_at DESC LIMIT ?`,
        q, like, like, category, category, sinceHours, sinceHours, limit);
    },
    article: (slug: string) =>
      one<ArticleRow>(`SELECT a.*, c.name AS category_name, c.desk_slug FROM articles a JOIN categories c ON c.slug=a.category_slug WHERE a.slug=? AND ${PUB}`, slug),
    articleSources: (id: number) => all<SourceLink>(`SELECT url,title,publisher,published_at,retrieved_at FROM article_sources WHERE article_id=? ORDER BY published_at`, id),
    corrections: (id: number) => all<{ note: string; created_at: string }>(`SELECT note,created_at FROM corrections WHERE article_id=? ORDER BY created_at`, id),
    countView: (id: number) => D.prepare(`UPDATE articles SET views=views+1 WHERE id=?`).bind(id).run(),
    page: (slug: string) => one<{ slug: string; title: string; body_md: string; is_draft: number; updated_at: string }>(`SELECT * FROM pages WHERE slug=?`, slug),
    pages: () => all<{ slug: string; title: string }>(`SELECT slug,title FROM pages ORDER BY title`),
    sitemapArticles: (hours?: number) =>
      all<{ slug: string; headline: string; published_at: string; updated_at: string }>(
        hours ? `SELECT slug,headline,published_at,updated_at FROM articles WHERE status='published' AND published_at > datetime('now','-' || ? || ' hours') ORDER BY published_at DESC LIMIT 1000`
              : `SELECT slug,headline,published_at,updated_at FROM articles WHERE status='published' ORDER BY published_at DESC LIMIT 5000`,
        ...(hours ? [hours] : [])),

    setting: async (key: string, fallback = '') => (await one<{ value: string }>(`SELECT value FROM settings WHERE key=?`, key))?.value ?? fallback,
    settings: async () => Object.fromEntries((await all<{ key: string; value: string }>(`SELECT key,value FROM settings`)).map((r) => [r.key, r.value])) as Record<string, string>,
    setSetting: (key: string, value: string) =>
      D.prepare(`INSERT INTO settings (key,value,updated_at) VALUES (?,?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`).bind(key, value).run(),
    audit: (actor: string, action: string, target?: string, detail?: string) =>
      D.prepare(`INSERT INTO audit_log (actor,action,target,detail) VALUES (?,?,?,?)`).bind(actor, action, target ?? null, detail ?? null).run(),
  };
};
export type DB = ReturnType<typeof db>;
