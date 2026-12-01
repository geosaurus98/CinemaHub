import { PROVIDER_LABELS } from './catalog';
import { formatRuntime, usd } from './dates';
import type { LibraryEntry, Title } from './types';

export interface CompareRow { label: string; values: string[]; note?: string; winner?: number | null }

const fmtRating = (t: Title, provider: string) => { const r = t.ratings.find((x) => x.provider === provider); return r ? (r.scale === 100 ? `${r.score}%` : `${r.score.toFixed(1)}/10`) : 'Not available'; };

/**
 * Side-by-side rows for 2+ titles. Each provider's rating gets its own row (never combined). Money rows show "Not available"
 * rather than zero. `winner` is only set for neutral, comparable facts (same-provider rating, runtime shorter), and never for revenue.
 */
export function compareTitles(titles: Title[], entries: Map<string, LibraryEntry>): CompareRow[] {
  const rows: CompareRow[] = [];
  const row = (label: string, f: (t: Title) => string, extra: Partial<CompareRow> = {}) => rows.push({ label, values: titles.map(f), ...extra });
  row('Year', (t) => String(t.year ?? 'Unknown'));
  row('Runtime', (t) => formatRuntime(t.runtime));
  row('Directors', (t) => t.directors.map((d) => d.name).join(', ') || 'Not available');
  row('Genres', (t) => t.genres.join(', ') || 'Not available');
  row('Language / country', (t) => [t.languages.join(', '), t.countries.join(', ')].filter(Boolean).join(' · ') || 'Not available');
  const providers = [...new Set(titles.flatMap((t) => t.ratings.map((r) => r.provider)))];
  for (const p of providers) {
    const scores = titles.map((t) => t.ratings.find((r) => r.provider === p));
    const comparable = scores.every(Boolean) && new Set(scores.map((s) => s!.scale)).size === 1;
    const best = comparable ? Math.max(...scores.map((s) => s!.score)) : null;
    const winners = comparable ? scores.map((s, i) => (s!.score === best ? i : -1)).filter((i) => i >= 0) : [];
    rows.push({ label: PROVIDER_LABELS[p] ?? p, values: titles.map((t) => fmtRating(t, p)), winner: winners.length === 1 ? winners[0] : null, note: comparable ? undefined : 'Not every title has this score, so no comparison is drawn.' });
  }
  row('Budget', (t) => (t.budget != null ? usd(t.budget) : 'Not available'));
  row('Box office', (t) => (t.revenue != null ? usd(t.revenue) : 'Not available'), { note: 'Worldwide gross reflects release scale and era, not quality, so no winner is marked.' });
  row('Awards listed', (t) => (t.awards?.length ? String(t.awards.length) : 'No data'));
  const shared = (() => { const sets = titles.map((t) => new Set(t.cast.map((c) => c.name))); return [...sets[0] ?? []].filter((n) => sets.every((s) => s.has(n))); })();
  row('Top cast', (t) => t.cast.slice(0, 4).map((c) => c.name).join(', ') || 'Not available', { note: shared.length ? `In common: ${shared.join(', ')}` : 'No cast in common.' });
  row('Your rating', (t) => { const r = entries.get(t.id)?.rating; return r != null ? `${r}/10` : 'Not rated'; });
  row('Times watched', (t) => String(Math.max(entries.get(t.id)?.views.length ?? 0, entries.get(t.id)?.lists.includes('watched') ? 1 : 0)));
  return rows;
}
