import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatDate, formatRuntime, nzDateKey } from '@/lib/dates';
import { buildWrapped, comparePeriods, computeStats, computeStreaks, monthPeriod, yearPeriod } from '@/lib/stats';
import type { EpisodeProgress } from '@/lib/types';
import { catalog, TODAY, watchedEntry } from './helpers';

describe('date handling (Pacific/Auckland)', () => {
  it('uses the NZ calendar day, not UTC', () => {
    // 11:30pm UTC on 31 Dec is already 12:30pm on 1 Jan in Auckland (NZDT, UTC+13)
    expect(nzDateKey(new Date('2025-12-31T23:30:00Z'))).toBe('2026-01-01');
    // 12:30am NZST (UTC+12) on 1 Jul is still 30 Jun in UTC
    expect(nzDateKey(new Date('2026-06-30T12:30:00Z'))).toBe('2026-07-01');
  });
  it('day arithmetic is DST-safe across NZ daylight saving changes', () => {
    expect(daysBetween('2026-09-26', '2026-09-28')).toBe(2); // spring-forward weekend
    expect(daysBetween('2026-04-04', '2026-04-06')).toBe(2); // fall-back weekend
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('formats en-NZ', () => {
    expect(formatDate('2026-03-05')).toBe('5 Mar 2026');
    expect(formatRuntime(135)).toBe('2 h 15 min');
    expect(formatRuntime(undefined)).toBe('Unknown');
  });
});

describe('streaks', () => {
  it('finds the longest run and a live current run', () => {
    const s = computeStreaks(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-10', '2026-11-30', '2026-12-01'], '2026-12-01');
    expect(s).toEqual({ longest: 3, current: 2, longestEnd: '2026-11-03' });
  });
  it('a streak ending yesterday is still current; older is not', () => {
    expect(computeStreaks(['2026-11-30'], '2026-12-01').current).toBe(1);
    expect(computeStreaks(['2026-11-28'], '2026-12-01').current).toBe(0);
  });
  it('ignores duplicates and handles empty', () => {
    expect(computeStreaks(['2026-11-01', '2026-11-01'], TODAY).longest).toBe(1);
    expect(computeStreaks([], TODAY)).toEqual({ longest: 0, current: 0, longestEnd: null });
  });
});

describe('viewing statistics', () => {
  const entries = [
    watchedEntry('the-godfather', { rating: 10, dates: ['2026-01-10', '2026-03-01'], service: 'Neon' }), // 175 min ×2
    watchedEntry('alien', { rating: 8, dates: ['2025-11-20'] }), // 117
    watchedEntry('parasite', { rating: 9, dates: [null] }), // undated, 132
    watchedEntry('inception', { rating: null, dates: ['2026-01-11'] }), // 148, unrated
  ];
  const s = computeStats(entries, catalog, [], {}, TODAY);
  it('counts films, viewings, rewatches and hours', () => {
    expect(s.films).toBe(4);
    expect(s.viewings).toBe(5);
    expect(s.rewatches).toBe(1);
    expect(s.minutes).toBe(175 * 2 + 117 + 132 + 148);
    expect(s.hours).toBe(12.5); // 747 min = 12.45 h, rounded to 1 dp
  });
  it('average rating uses only rated titles', () => {
    expect(s.ratedCount).toBe(3);
    expect(s.averageRating).toBe(9);
  });
  it('distributions', () => {
    expect(s.genres.find((g) => g.key === 'Drama')?.count).toBeGreaterThanOrEqual(2);
    expect(s.decades.map((d) => d.key)).toEqual(['1970s', '2010s']);
    expect(s.countries.map((c) => c.key).sort()).toEqual(['GB', 'KR', 'US']);
    expect(s.services).toEqual([{ key: 'Neon', count: 2, minutes: 350 }]); // both Godfather viewings were on Neon
  });
  it('undated viewings count in totals but are excluded (and reported) from a period', () => {
    const y = computeStats(entries, catalog, [], yearPeriod(2026), TODAY);
    expect(y.viewings).toBe(3); // godfather×2 + inception
    expect(y.undatedExcluded).toBe(1);
    expect(y.films).toBe(2);
  });
  it('monthly breakdown', () => {
    const jan = computeStats(entries, catalog, [], monthPeriod('2026-01'), TODAY);
    expect(jan.films).toBe(2);
    expect(jan.monthly).toEqual([{ month: '2026-01', films: 2, episodes: 0, minutes: 175 + 148 }]);
  });
  it('episodes add to hours and months', () => {
    const progress: EpisodeProgress[] = [
      { key: 'demo:tv-the-long-winter#s1e1', titleId: 'demo:tv-the-long-winter', season: 1, episode: 1, watchedAt: '2026-01-12' },
      { key: 'demo:tv-the-long-winter#s1e2', titleId: 'demo:tv-the-long-winter', season: 1, episode: 2, watchedAt: '2026-01-13' },
    ];
    const withEps = computeStats(entries, catalog, progress, monthPeriod('2026-01'), TODAY);
    expect(withEps.episodes).toBe(2);
    expect(withEps.minutes).toBe(175 + 148 + 58 * 2);
    expect(withEps.streak.longest).toBe(4); // 10th (Godfather), 11th (Inception), 12th & 13th (episodes)
  });
  it('compares periods', () => {
    const a = computeStats(entries, catalog, [], monthPeriod('2025-11'), TODAY);
    const b = computeStats(entries, catalog, [], monthPeriod('2026-01'), TODAY);
    const row = comparePeriods(a, b).find((r) => r.metric === 'Films watched')!;
    expect(row).toMatchObject({ a: 1, b: 2, delta: 1 });
  });
  it('watchlist growth is cumulative', () => {
    expect(s.watchlistGrowth.at(-1)!.total).toBe(4);
  });
});

describe('Wrapped report', () => {
  const entries = [
    watchedEntry('the-godfather', { rating: 10, dates: ['2026-01-10'] }),
    watchedEntry('alien', { rating: 8, dates: ['2026-01-20'] }),
    watchedEntry('psycho', { rating: 9, dates: ['2026-03-02'] }),
  ];
  it('summarises the year', () => {
    const w = buildWrapped(2026, entries, catalog, [], TODAY);
    expect(w.hasData).toBe(true);
    expect(w.busiestMonth).toEqual({ month: '2026-01', films: 2 });
    expect(w.firstFilm).toEqual({ title: 'The Godfather', date: '2026-01-10' });
    expect(w.lastFilm?.title).toBe('Psycho');
    expect(w.highestRated[0]).toEqual({ title: 'The Godfather', rating: 10 });
    expect(w.longest?.title).toBe('The Godfather');
    expect(w.shortest?.title).toBe('Psycho');
    expect(w.oldest).toEqual({ title: 'Psycho', year: 1960 });
  });
  it('reports an empty year honestly', () => expect(buildWrapped(2019, entries, catalog, [], TODAY).hasData).toBe(false));
});
