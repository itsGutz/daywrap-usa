// News discovery from the source registry. Everything fetched here is UNTRUSTED:
// it is reduced to plain text, length-capped, and later passed to AI models only
// inside clearly delimited data blocks (see pipeline.ts). It is never rendered as HTML.
import { XMLParser } from 'fast-xml-parser';

export interface SourceRow { id: number; name: string; kind: string; url: string; categories: string | null; trust_level: number; commercial_use: number; license: string; attribution: string | null }
export interface Item { url: string; title: string; summary: string; published_at: string | null }

const UA = 'DayWrapUSA-NewsBot/1.0 (+https://daywrapusa.com; news aggregation of public government releases)';
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' };

/** HTML → plain text, entity-decoded, whitespace-collapsed, length-capped. */
export function plainText(html: unknown, max = 2000): string {
  return String(html ?? '')
    .replace(/<(script|style|noscript|svg|nav|header|footer|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e: string) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m)
    .replace(/[ \t\f\v ]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

const isoOrNull = (s: unknown) => { const d = new Date(String(s ?? '')); return isNaN(+d) ? null : d.toISOString().replace('T', ' ').slice(0, 19); };
const httpUrl = (u: unknown) => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.toString() : null; } catch { return null; } };
const txt = (v: unknown): string => (v && typeof v === 'object' ? String((v as Record<string, unknown>)['#text'] ?? '') : String(v ?? ''));

export async function fetchText(url: string, accept: string, fetcher: typeof fetch = fetch, timeoutMs = 10000) {
  const r = await fetcher(url, { headers: { 'user-agent': UA, accept }, signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const body = await r.text();
  if (body.length > 8_000_000) throw new Error('Response too large');
  return body;
}

export function parseFeed(xml: string): Item[] {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', processEntities: true, htmlEntities: true });
  const doc = p.parse(xml) as Record<string, any>;
  const arr = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
  const out: Item[] = [];
  for (const it of arr(doc?.rss?.channel?.item).concat(arr(doc?.['rdf:RDF']?.item))) {
    const url = httpUrl(txt(it.link) || txt(it.guid));
    const title = plainText(txt(it.title), 300);
    if (url && title) out.push({ url, title, summary: plainText(txt(it.description) || txt(it['content:encoded']), 1500), published_at: isoOrNull(txt(it.pubDate) || txt(it['dc:date'])) });
  }
  for (const e of arr(doc?.feed?.entry)) {
    const links = arr(e.link) as Record<string, string>[];
    const url = httpUrl((links.find((l) => !l['@rel'] || l['@rel'] === 'alternate') ?? links[0])?.['@href']);
    const title = plainText(txt(e.title), 300);
    if (url && title) out.push({ url, title, summary: plainText(txt(e.summary) || txt(e.content), 1500), published_at: isoOrNull(txt(e.updated) || txt(e.published)) });
  }
  return out;
}

/** National Weather Service alerts: only Severe/Extreme, to avoid flooding the newsroom. */
export function parseNws(json: string): Item[] {
  const j = JSON.parse(json) as { features?: { properties?: Record<string, string> }[] };
  return (j.features ?? []).map((f) => f.properties ?? {})
    .filter((p) => ['Severe', 'Extreme'].includes(p.severity) && p.status === 'Actual')
    .map((p) => ({ url: httpUrl(p['@id'] || p.id) ?? '', title: plainText(p.headline || p.event, 300), summary: plainText(`${p.areaDesc ?? ''}\n${p.description ?? ''}\n${p.instruction ?? ''}`, 1500), published_at: isoOrNull(p.sent) }))
    .filter((i) => i.url && i.title);
}

export async function fetchSource(s: SourceRow, fetcher: typeof fetch = fetch): Promise<Item[]> {
  if (s.kind === 'rss') return parseFeed(await fetchText(s.url, 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5', fetcher));
  if (s.kind === 'api' && /api\.weather\.gov\/alerts/.test(s.url)) return parseNws(await fetchText(s.url, 'application/geo+json', fetcher));
  return []; // other kinds are reference-only until a dedicated, permitted integration exists (no scraping)
}

// ---------- duplicate detection ----------
const STOP = new Set('a an the and or of to in on for at by with from as is are was were be been it its this that after over into new says say said us u.s. will than more amid about up out'.split(' '));
export const tokens = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
export function similarity(a: string, b: string) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}
export async function urlHash(u: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u.replace(/#.*$/, '').replace(/\/$/, '')));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}
