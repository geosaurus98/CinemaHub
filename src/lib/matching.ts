import type { Catalog } from './catalog';
import { normaliseText } from './catalog';
import type { Title } from './types';

const ROMAN: Record<string, string> = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };

/** Normalised key for matching imported titles to catalogue titles. */
export function matchKey(title: string): string {
  let n = normaliseText(title).replace(/^(the|a|an) /, '');
  n = n.split(' ').map((w) => ROMAN[w] ?? w).join(' ');
  n = n.replace(/\bpart (\d)/g, '$1').replace(/\bchapter (\d)/g, '$1');
  return n.replace(/\s+/g, ' ').trim();
}

/** Optimal-string-alignment distance: Levenshtein plus adjacent transpositions (the most common typing error). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array<number>(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[m]![n]!;
}

export const similarity = (a: string, b: string) => (a || b ? 1 - levenshtein(a, b) / Math.max(a.length, b.length) : 1);

export interface MatchResult { titleId: string; confidence: number; method: 'external-id' | 'exact' | 'year-tolerant' | 'fuzzy' }

export interface MatchQuery { title: string; year?: number | null; ids?: { tmdb?: string; imdb?: string } }

/**
 * Match an imported record to a catalogue title.
 * Order: external ids → exact (title+year) → exact title ±1 year → fuzzy (>=0.88 similarity, year within 1).
 * Never matches on title alone when a year is supplied and disagrees by more than a year.
 */
export function matchTitle(catalog: Pick<Catalog, 'titles'>, q: MatchQuery, kind: 'movie' | 'tv' = 'movie'): MatchResult | null {
  const pool = catalog.titles.filter((t) => t.kind === kind);
  if (q.ids?.imdb || q.ids?.tmdb) {
    const hit = pool.find((t) => (q.ids?.imdb && t.provenance.ids.imdb === q.ids.imdb) || (q.ids?.tmdb && t.provenance.ids.tmdb === q.ids.tmdb));
    if (hit) return { titleId: hit.id, confidence: 1, method: 'external-id' };
  }
  const key = matchKey(q.title);
  if (!key) return null;
  const yearOk = (t: Title, tol: number) => q.year == null || t.year == null || Math.abs(t.year - q.year) <= tol;

  const exact = pool.filter((t) => matchKey(t.title) === key || (t.originalTitle && matchKey(t.originalTitle) === key));
  const e0 = exact.find((t) => yearOk(t, 0));
  if (e0) return { titleId: e0.id, confidence: 1, method: 'exact' };
  const e1 = exact.find((t) => yearOk(t, 1));
  if (e1) return { titleId: e1.id, confidence: 0.9, method: 'year-tolerant' };

  let best: { t: Title; s: number } | null = null;
  for (const t of pool) {
    if (!yearOk(t, 1)) continue;
    const s = Math.max(similarity(key, matchKey(t.title)), t.originalTitle ? similarity(key, matchKey(t.originalTitle)) : 0);
    if (s >= 0.88 && (!best || s > best.s)) best = { t, s };
  }
  return best ? { titleId: best.t.id, confidence: Math.round(best.s * 100) / 100, method: 'fuzzy' } : null;
}

/** Stable id for a title that exists only in the user's imported data. */
export function stubId(title: string, year?: number | null): string {
  return `import:${matchKey(title).replace(/ /g, '-')}-${year ?? 'na'}`;
}
