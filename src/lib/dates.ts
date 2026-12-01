/** All user-facing dates use Pacific/Auckland and en-NZ. Date keys are YYYY-MM-DD in that zone. */
export const TZ = 'Pacific/Auckland';

const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

export function nzDateKey(d: Date | string | number = new Date()): string {
  return keyFmt.format(typeof d === 'string' || typeof d === 'number' ? new Date(d) : d);
}

export function parseKey(key: string): { y: number; m: number; d: number } {
  const [y, m, d] = key.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

/** Whole-day difference b - a for two date keys (DST-safe: uses UTC midnights of the calendar dates). */
export function daysBetween(a: string, b: string): number {
  const pa = parseKey(a), pb = parseKey(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}

export function addDays(key: string, n: number): string {
  const p = parseKey(key);
  return new Date(Date.UTC(p.y, p.m - 1, p.d + n)).toISOString().slice(0, 10);
}

export const monthKey = (key: string) => key.slice(0, 7);
export const yearOf = (key: string) => Number(key.slice(0, 4));

export function formatDate(key: string | undefined | null, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!key) return 'Unknown';
  const p = parseKey(key.slice(0, 10));
  return new Intl.DateTimeFormat('en-NZ', { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(p.y, p.m - 1, p.d)));
}

export const formatMonth = (mk: string) => formatDate(`${mk}-01`, { month: 'long', year: 'numeric' });

export const nzd = (n: number) => new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', maximumFractionDigits: 0 }).format(n);

/** Box-office style figures are reported by providers in USD; we never convert silently. */
export function usd(n: number): string {
  if (n >= 1e9) return `US$${(n / 1e9).toFixed(2)} b`;
  if (n >= 1e6) return `US$${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} m`;
  return `US$${n.toLocaleString('en-NZ')}`;
}

export function formatRuntime(min: number | undefined): string {
  if (!min) return 'Unknown';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

export const formatHours = (min: number) => `${(min / 60).toLocaleString('en-NZ', { maximumFractionDigits: 1 })} h`;

export const sameMonthDay = (a: string, b: string) => a.slice(5, 10) === b.slice(5, 10);
