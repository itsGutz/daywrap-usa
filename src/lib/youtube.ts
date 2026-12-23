// Latest videos from the YouTube channel via its public RSS feed (no API key needed).
// Cached in KV for 30 minutes. If YouTube can't be reached, callers show a plain link instead.
import { XMLParser } from 'fast-xml-parser';

export interface Video { id: string; title: string; published: string; description: string; thumb: string }

export async function latestVideos(env: Env, channelId: string, limit = 8): Promise<Video[] | null> {
  if (!/^UC[\w-]{22}$/.test(channelId)) return null;
  const key = `yt:${channelId}`;
  const cached = await env.SESSION.get(key);
  if (cached) return (JSON.parse(cached) as Video[]).slice(0, limit);
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' }).parse(await r.text()) as Record<string, any>;
    const entries = doc?.feed?.entry ? (Array.isArray(doc.feed.entry) ? doc.feed.entry : [doc.feed.entry]) : [];
    const vids: Video[] = entries.map((e: any) => ({
      id: String(e['yt:videoId'] ?? ''),
      title: String(e.title ?? '').slice(0, 200),
      published: String(e.published ?? ''),
      description: String(e['media:group']?.['media:description'] ?? '').slice(0, 1000),
      thumb: `https://i.ytimg.com/vi/${String(e['yt:videoId'] ?? '')}/hqdefault.jpg`,
    })).filter((v: Video) => /^[\w-]{11}$/.test(v.id));
    await env.SESSION.put(key, JSON.stringify(vids), { expirationTtl: 1800 });
    return vids.slice(0, limit);
  } catch {
    return null;
  }
}
