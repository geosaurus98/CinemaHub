import type { Catalog } from './catalog';
import { decadeOf } from './catalog';
import { addDays, daysBetween, monthKey, nzDateKey, yearOf } from './dates';
import type { EpisodeProgress, LibraryEntry, Title } from './types';
import { epKey } from './episodes';

export interface ViewRecord {
  titleId: string; title: Title | undefined; date: string | null; rating?: number; service?: string; isRewatch: boolean; minutes: number | null;
}

/** Flatten library entries into individual viewings. A watched entry with no recorded views counts as one undated viewing. */
export function flattenViews(entries: LibraryEntry[], catalog: Pick<Catalog, 'get'>): ViewRecord[] {
  const out: ViewRecord[] = [];
  for (const e of entries) {
    const t = catalog.get(e.titleId);
    if (t?.kind === 'tv') continue; // TV is measured by episodes, not viewings
    const views = e.views.length ? [...e.views] : e.lists.includes('watched') ? [{ id: 'implicit', date: null as string | null, rating: undefined, service: undefined }] : [];
    // Dated viewings first in chronological order, so "first viewing" is meaningful.
    views.sort((a, b) => (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1);
    views.forEach((v, i) => out.push({ titleId: e.titleId, title: t, date: v.date, rating: v.rating, service: v.service, isRewatch: i > 0, minutes: t?.runtime ?? null }));
  }
  return out;
}

export interface Period { from?: string; to?: string } // inclusive date keys

const inPeriod = (d: string | null, p: Period) => d !== null && (!p.from || d >= p.from) && (!p.to || d <= p.to);

export interface Count { key: string; count: number; minutes?: number }
export interface Stats {
  period: Period;
  films: number; viewings: number; rewatches: number; episodes: number;
  minutes: number; hours: number; unknownRuntime: number; undatedExcluded: number;
  averageRating: number | null; ratedCount: number; ratingDistribution: { rating: number; count: number }[];
  genres: Count[]; decades: Count[]; countries: Count[]; languages: Count[]; services: Count[];
  directors: (Count & { avgRating: number | null })[]; actors: (Count & { avgRating: number | null })[];
  monthly: { month: string; films: number; episodes: number; minutes: number }[];
  watchlistGrowth: { month: string; added: number; total: number }[];
  rewatchRate: number; streak: { longest: number; current: number; longestEnd: string | null };
  mostRewatched: { titleId: string; title: string; count: number }[];
}

function tally<T>(items: T[], keys: (i: T) => string[], minutes?: (i: T) => number): Count[] {
  const m = new Map<string, Count>();
  for (const it of items) for (const k of new Set(keys(it))) {
    const c = m.get(k) ?? { key: k, count: 0, minutes: 0 };
    c.count++; c.minutes = (c.minutes ?? 0) + (minutes?.(it) ?? 0);
    m.set(k, c);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** Longest and current run of consecutive days that include at least one viewing. `today` makes "current" testable. */
export function computeStreaks(dates: string[], today: string): { longest: number; current: number; longestEnd: string | null } {
  const days = [...new Set(dates)].sort();
  if (!days.length) return { longest: 0, current: 0, longestEnd: null };
  let longest = 1, run = 1, longestEnd = days[0]!;
  for (let i = 1; i < days.length; i++) {
    run = daysBetween(days[i - 1]!, days[i]!) === 1 ? run + 1 : 1;
    if (run > longest) { longest = run; longestEnd = days[i]!; }
  }
  const last = days[days.length - 1]!;
  let current = 0;
  if (daysBetween(last, today) <= 1) {
    current = 1;
    for (let i = days.length - 2; i >= 0; i--) { if (daysBetween(days[i]!, days[i + 1]!) === 1) current++; else break; }
  }
  return { longest, current, longestEnd };
}

export function computeStats(
  entries: LibraryEntry[], catalog: Catalog, progress: EpisodeProgress[], period: Period = {}, today = nzDateKey(),
): Stats {
  const all = flattenViews(entries, catalog);
  const scoped = !period.from && !period.to;
  const views = scoped ? all : all.filter((v) => inPeriod(v.date, period));
  const undatedExcluded = scoped ? 0 : all.filter((v) => v.date === null).length;
  const eps = scoped ? progress : progress.filter((p) => inPeriod(p.watchedAt, period));

  const episodeMinutes = (p: EpisodeProgress) => {
    const t = catalog.get(p.titleId);
    const ep = t?.seasons?.find((s) => s.number === p.season)?.episodes.find((e) => e.number === p.episode);
    return ep?.runtime ?? t?.runtime ?? 0;
  };
  const known = views.filter((v) => v.minutes != null);
  const minutes = known.reduce((a, v) => a + v.minutes!, 0) + eps.reduce((a, p) => a + episodeMinutes(p), 0);

  const entryMap = new Map(entries.map((e) => [e.titleId, e]));
  const viewed = [...new Map(views.map((v) => [v.titleId, v])).values()]; // distinct titles
  const ratedTitles = viewed.map((v) => entryMap.get(v.titleId)?.rating).filter((r): r is number => typeof r === 'number');

  const peopleStats = (pick: (t: Title) => { personId: string; name: string }[]) => {
    const m = new Map<string, { name: string; count: number; ratings: number[] }>();
    for (const v of viewed) {
      if (!v.title) continue;
      const r = entryMap.get(v.titleId)?.rating;
      for (const p of pick(v.title).slice(0, 8)) {
        const x = m.get(p.personId) ?? { name: p.name, count: 0, ratings: [] };
        x.count++; if (typeof r === 'number') x.ratings.push(r);
        m.set(p.personId, x);
      }
    }
    return [...m.entries()].map(([id, x]) => ({ key: id, label: x.name, count: x.count, avgRating: x.ratings.length ? Math.round((x.ratings.reduce((a, b) => a + b, 0) / x.ratings.length) * 10) / 10 : null }))
      .sort((a, b) => b.count - a.count || (b.avgRating ?? 0) - (a.avgRating ?? 0)).slice(0, 15)
      .map((x) => ({ key: x.label, count: x.count, avgRating: x.avgRating }));
  };

  const dates = [...views.map((v) => v.date), ...eps.map((p) => p.watchedAt)].filter((d): d is string => !!d);
  const months = new Map<string, { films: number; episodes: number; minutes: number }>();
  const bump = (d: string | null, f: 'films' | 'episodes', mins: number) => {
    if (!d) return;
    const k = monthKey(d);
    const m = months.get(k) ?? { films: 0, episodes: 0, minutes: 0 };
    m[f]++; m.minutes += mins; months.set(k, m);
  };
  views.forEach((v) => bump(v.date, 'films', v.minutes ?? 0));
  eps.forEach((p) => bump(p.watchedAt, 'episodes', episodeMinutes(p)));

  const addedByMonth = new Map<string, number>();
  for (const e of entries) addedByMonth.set(monthKey(e.addedAt.slice(0, 10)), (addedByMonth.get(monthKey(e.addedAt.slice(0, 10))) ?? 0) + 1);
  let running = 0;
  const watchlistGrowth = [...addedByMonth.entries()].sort().map(([month, added]) => ({ month, added, total: (running += added) }));

  const ratingBuckets = new Map<number, number>();
  for (const r of ratedTitles) ratingBuckets.set(Math.floor(r), (ratingBuckets.get(Math.floor(r)) ?? 0) + 1);

  const rewatchCounts = new Map<string, number>();
  views.forEach((v) => rewatchCounts.set(v.titleId, (rewatchCounts.get(v.titleId) ?? 0) + 1));

  const rewatches = views.filter((v) => v.isRewatch).length;
  return {
    period, films: viewed.length, viewings: views.length, rewatches, episodes: eps.length,
    minutes, hours: Math.round((minutes / 60) * 10) / 10, unknownRuntime: views.length - known.length, undatedExcluded,
    averageRating: ratedTitles.length ? Math.round((ratedTitles.reduce((a, b) => a + b, 0) / ratedTitles.length) * 100) / 100 : null,
    ratedCount: ratedTitles.length,
    ratingDistribution: Array.from({ length: 11 }, (_, i) => ({ rating: i, count: ratingBuckets.get(i) ?? 0 })),
    genres: tally(viewed, (v) => v.title?.genres ?? [], (v) => v.minutes ?? 0),
    decades: tally(viewed.filter((v) => v.title?.year), (v) => [`${decadeOf(v.title!.year!)}s`]).sort((a, b) => a.key.localeCompare(b.key)),
    countries: tally(viewed, (v) => v.title?.countries ?? []),
    languages: tally(viewed, (v) => v.title?.languages ?? []),
    services: tally(views.filter((v) => v.service), (v) => [v.service!], (v) => v.minutes ?? 0),
    directors: peopleStats((t) => t.directors), actors: peopleStats((t) => t.cast),
    monthly: [...months.entries()].sort().map(([month, m]) => ({ month, ...m })),
    watchlistGrowth,
    rewatchRate: viewed.length ? Math.round((rewatches / viewed.length) * 1000) / 10 : 0,
    streak: computeStreaks(dates, today),
    mostRewatched: [...rewatchCounts.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([titleId, count]) => ({ titleId, title: catalog.get(titleId)?.title ?? titleId, count })),
  };
}

// ---- period helpers, comparison, wrapped ----

export const yearPeriod = (y: number): Period => ({ from: `${y}-01-01`, to: `${y}-12-31` });
export function monthPeriod(mk: string): Period {
  const [y, m] = mk.split('-').map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return { from: `${mk}-01`, to: `${mk}-${String(last).padStart(2, '0')}` };
}

export interface Comparison { metric: string; a: number | null; b: number | null; delta: number | null; format: 'int' | 'hours' | 'rating' | 'percent' }
export function comparePeriods(a: Stats, b: Stats): Comparison[] {
  const row = (metric: string, x: number | null, y: number | null, format: Comparison['format'] = 'int'): Comparison => ({ metric, a: x, b: y, delta: x != null && y != null ? Math.round((y - x) * 100) / 100 : null, format });
  return [
    row('Films watched', a.films, b.films), row('Viewings', a.viewings, b.viewings), row('Episodes watched', a.episodes, b.episodes),
    row('Hours watched', a.hours, b.hours, 'hours'), row('Average personal rating', a.averageRating, b.averageRating, 'rating'),
    row('Rewatch rate', a.rewatchRate, b.rewatchRate, 'percent'), row('Longest streak (days)', a.streak.longest, b.streak.longest),
    row('Countries represented', a.countries.length, b.countries.length), row('Genres explored', a.genres.length, b.genres.length),
  ];
}

export interface Wrapped {
  year: number; stats: Stats;
  topGenre?: string; topDecade?: string; topDirector?: string; topActor?: string;
  busiestMonth?: { month: string; films: number }; firstFilm?: { title: string; date: string }; lastFilm?: { title: string; date: string };
  highestRated: { title: string; rating: number }[]; longest?: { title: string; minutes: number }; shortest?: { title: string; minutes: number };
  oldest?: { title: string; year: number }; newToYou: number; countries: number; hasData: boolean;
}

export function buildWrapped(year: number, entries: LibraryEntry[], catalog: Catalog, progress: EpisodeProgress[], today = nzDateKey()): Wrapped {
  const stats = computeStats(entries, catalog, progress, yearPeriod(year), today);
  const views = flattenViews(entries, catalog).filter((v) => v.date && yearOf(v.date) === year && v.title);
  const sorted = [...views].sort((a, b) => a.date!.localeCompare(b.date!));
  const entryMap = new Map(entries.map((e) => [e.titleId, e]));
  const withRuntime = views.filter((v) => v.minutes);
  const distinct = [...new Map(views.map((v) => [v.titleId, v])).values()];
  const busiest = [...stats.monthly].sort((a, b) => b.films - a.films)[0];
  return {
    year, stats, hasData: views.length > 0 || stats.episodes > 0,
    topGenre: stats.genres[0]?.key, topDecade: stats.decades.length ? [...stats.decades].sort((a, b) => b.count - a.count)[0]!.key : undefined,
    topDirector: stats.directors[0]?.key, topActor: stats.actors[0]?.key,
    busiestMonth: busiest && busiest.films ? { month: busiest.month, films: busiest.films } : undefined,
    firstFilm: sorted[0] ? { title: sorted[0].title!.title, date: sorted[0].date! } : undefined,
    lastFilm: sorted.length ? { title: sorted[sorted.length - 1]!.title!.title, date: sorted[sorted.length - 1]!.date! } : undefined,
    highestRated: distinct.map((v) => ({ title: v.title!.title, rating: entryMap.get(v.titleId)?.rating ?? -1 })).filter((x) => x.rating >= 0).sort((a, b) => b.rating - a.rating).slice(0, 5),
    longest: withRuntime.length ? (() => { const v = [...withRuntime].sort((a, b) => b.minutes! - a.minutes!)[0]!; return { title: v.title!.title, minutes: v.minutes! }; })() : undefined,
    shortest: withRuntime.length ? (() => { const v = [...withRuntime].sort((a, b) => a.minutes! - b.minutes!)[0]!; return { title: v.title!.title, minutes: v.minutes! }; })() : undefined,
    oldest: distinct.filter((v) => v.title!.year).sort((a, b) => a.title!.year! - b.title!.year!)[0] ? (() => { const v = distinct.filter((x) => x.title!.year).sort((a, b) => a.title!.year! - b.title!.year!)[0]!; return { title: v.title!.title, year: v.title!.year! }; })() : undefined,
    newToYou: distinct.filter((v) => !v.isRewatch && entryMap.get(v.titleId)?.views.filter((x) => x.date && yearOf(x.date) < year).length === 0).length,
    countries: stats.countries.length,
  };
}

export interface Milestone { id: string; label: string; achieved: boolean; progress: number; target: number }
export function milestones(stats: Stats): Milestone[] {
  const films = [10, 50, 100, 250, 500, 1000];
  const nextFilm = films.find((m) => stats.films < m) ?? films[films.length - 1]!;
  const hours = [24, 100, 250, 500, 1000];
  const nextHours = hours.find((m) => stats.hours < m) ?? hours[hours.length - 1]!;
  return [
    ...films.filter((m) => stats.films >= m).slice(-1).map((m) => ({ id: `films-${m}`, label: `${m} films watched`, achieved: true, progress: m, target: m })),
    { id: `films-next-${nextFilm}`, label: `${nextFilm} films watched`, achieved: stats.films >= nextFilm, progress: Math.min(stats.films, nextFilm), target: nextFilm },
    { id: `hours-next-${nextHours}`, label: `${nextHours} hours watched`, achieved: stats.hours >= nextHours, progress: Math.min(Math.round(stats.hours), nextHours), target: nextHours },
    { id: 'streak-7', label: 'A 7-day viewing streak', achieved: stats.streak.longest >= 7, progress: Math.min(stats.streak.longest, 7), target: 7 },
    { id: 'countries-10', label: 'Films from 10 countries', achieved: stats.countries.length >= 10, progress: Math.min(stats.countries.length, 10), target: 10 },
  ];
}

export { addDays, epKey };
