// Admin-controlled site appearance (Admin → Appearance). Stored as JSON in settings.layout.
export interface Layout {
  live: { stocks: boolean; crypto: boolean; scores: boolean; weather: boolean; alerts: boolean };
  ticker: boolean;
  home: { trending: boolean; mostRead: boolean; wrap: boolean; picks: boolean; desks: boolean; videos: boolean; states: boolean; newsletter: boolean };
  logoText: boolean;
  logoVersion: string; // changes on every upload so browsers fetch the new logo
}
export const DEFAULT_LAYOUT: Layout = {
  // Live data feeds aren't connected yet, so they start hidden.
  live: { stocks: false, crypto: false, scores: false, weather: false, alerts: false },
  ticker: true,
  home: { trending: true, mostRead: true, wrap: true, picks: true, desks: true, videos: true, states: true, newsletter: true },
  logoText: true,
  logoVersion: '',
};
export function parseLayout(raw: string | undefined | null): Layout {
  try {
    const j = JSON.parse(raw || '{}');
    return { ...DEFAULT_LAYOUT, ...j, live: { ...DEFAULT_LAYOUT.live, ...j.live }, home: { ...DEFAULT_LAYOUT.home, ...j.home } };
  } catch { return DEFAULT_LAYOUT; }
}
export const logoUrl = (l: Layout) => (l.logoVersion ? `/logo?v=${encodeURIComponent(l.logoVersion)}` : '/favicon.svg');
