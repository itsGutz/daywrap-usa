// All reader-facing times are shown in America/New_York (DST handled by Intl).
export const TZ = 'America/New_York';

/** D1 stores UTC as 'YYYY-MM-DD HH:MM:SS'. */
export const parseDb = (s: string | null | undefined) => (s ? new Date(s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z')) : null);

export const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...o }).format(d);

export const fullDate = (d: Date) => fmt(d, { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

export function ago(d: Date | null, now = Date.now()) {
  if (!d) return '';
  const m = Math.round((now - d.getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  return fmt(d, { month: 'short', day: 'numeric' });
}

export const todayLine = () => fmt(new Date(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
