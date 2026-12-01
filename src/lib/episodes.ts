import type { Episode, EpisodeProgress, Title } from './types';

export const epKey = (season: number, episode: number) => `s${season}e${episode}`;
export const progressId = (titleId: string, season: number, episode: number) => `${titleId}#${epKey(season, episode)}`;

export function allEpisodes(t: Title): Episode[] {
  return (t.seasons ?? []).flatMap((s) => s.episodes);
}

const hasAired = (e: Episode, today: string) => !!e.airDate && e.airDate <= today;

export interface SeasonProgress { season: number; total: number; aired: number; watched: number; complete: boolean }
export interface SeriesProgress {
  watched: number; aired: number; total: number; percent: number;
  seasons: SeasonProgress[]; completedSeasons: number[];
  next?: Episode; // next unwatched episode that has aired
  upcoming: Episode[]; // not yet aired, with an air date
  finished: boolean; // every aired episode watched and nothing upcoming
}

/** Progress counts only episodes that have actually aired as "watchable"; future episodes never block a season being complete-so-far. */
export function seriesProgress(t: Title, progress: EpisodeProgress[], today: string): SeriesProgress {
  const watchedKeys = new Set(progress.filter((p) => p.titleId === t.id).map((p) => epKey(p.season, p.episode)));
  const eps = allEpisodes(t);
  const seasons: SeasonProgress[] = (t.seasons ?? []).map((s) => {
    const aired = s.episodes.filter((e) => hasAired(e, today));
    const watched = aired.filter((e) => watchedKeys.has(epKey(e.season, e.number))).length;
    return { season: s.number, total: s.episodes.length, aired: aired.length, watched, complete: aired.length > 0 && watched === aired.length && aired.length === s.episodes.length };
  });
  const aired = eps.filter((e) => hasAired(e, today));
  const watched = aired.filter((e) => watchedKeys.has(epKey(e.season, e.number))).length;
  const next = aired.find((e) => !watchedKeys.has(epKey(e.season, e.number)));
  const upcoming = eps.filter((e) => e.airDate && e.airDate > today).sort((a, b) => (a.airDate! < b.airDate! ? -1 : 1));
  return {
    watched, aired: aired.length, total: eps.length,
    percent: aired.length ? Math.round((watched / aired.length) * 100) : 0,
    seasons, completedSeasons: seasons.filter((s) => s.complete).map((s) => s.season),
    next, upcoming, finished: aired.length > 0 && !next && upcoming.length === 0,
  };
}

export function markEpisodes(titleId: string, eps: Episode[], date: string | null, existing: EpisodeProgress[]): EpisodeProgress[] {
  const have = new Set(existing.map((p) => p.key));
  const out: EpisodeProgress[] = [];
  for (const e of eps) {
    const key = progressId(titleId, e.season, e.number);
    if (!have.has(key)) out.push({ key, titleId, season: e.season, episode: e.number, watchedAt: date });
  }
  return out;
}

export function seasonEpisodes(t: Title, season: number, today: string, airedOnly = true): Episode[] {
  const s = t.seasons?.find((x) => x.number === season);
  return (s?.episodes ?? []).filter((e) => !airedOnly || hasAired(e, today));
}

/** Marking up to an episode marks every earlier aired episode too (catch-up). */
export function episodesUpTo(t: Title, season: number, episode: number, today: string): Episode[] {
  return allEpisodes(t).filter((e) => hasAired(e, today) && (e.season < season || (e.season === season && e.number <= episode)));
}

export interface HeatCell { season: number; episode: number; rating?: number; title: string; airDate?: string; tone: number | null }
export interface Heatmap {
  seasons: number[]; maxEpisodes: number; cells: HeatCell[]; min: number; max: number;
  best?: Episode; worst?: Episode; seasonAverages: { season: number; average: number | null; rated: number }[];
}

/** tone is 0..1 relative to the min/max of this series, so contrast is meaningful even for a uniformly strong show. */
export function ratingHeatmap(t: Title): Heatmap {
  const eps = allEpisodes(t);
  const rated = eps.filter((e) => typeof e.rating === 'number');
  const min = rated.length ? Math.min(...rated.map((e) => e.rating!)) : 0;
  const max = rated.length ? Math.max(...rated.map((e) => e.rating!)) : 0;
  const span = max - min;
  const cells: HeatCell[] = eps.map((e) => ({
    season: e.season, episode: e.number, rating: e.rating, title: e.title, airDate: e.airDate,
    tone: typeof e.rating === 'number' ? (span === 0 ? 0.5 : (e.rating - min) / span) : null,
  }));
  const seasons = (t.seasons ?? []).map((s) => s.number);
  const seasonAverages = (t.seasons ?? []).map((s) => {
    const r = s.episodes.filter((e) => typeof e.rating === 'number');
    return { season: s.number, average: r.length ? Math.round((r.reduce((a, e) => a + e.rating!, 0) / r.length) * 100) / 100 : null, rated: r.length };
  });
  return {
    seasons, maxEpisodes: Math.max(0, ...(t.seasons ?? []).map((s) => s.episodes.length)), cells, min, max,
    best: [...rated].sort((a, b) => b.rating! - a.rating!)[0], worst: [...rated].sort((a, b) => a.rating! - b.rating!)[0], seasonAverages,
  };
}
