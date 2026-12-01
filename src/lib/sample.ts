import type { Catalog } from './catalog';
import { primaryRating, ratingOutOf10 } from './catalog';
import { addDays } from './dates';
import { epKey } from './episodes';
import { newEntry } from './library';
import { seeded, shuffle } from './rng';
import type { EpisodeProgress, LibraryEntry } from './types';

export const SAMPLE_TAG = 'sample-data';

/**
 * Generates a clearly-labelled SAMPLE viewing history so dashboards, statistics and recommendations can be explored
 * before the user imports their own data. Every sample entry carries the `sample-data` tag so it can be removed in one click.
 * Deterministic for a given `today`.
 */
export function buildSampleLibrary(catalog: Catalog, today: string): { entries: LibraryEntry[]; progress: EpisodeProgress[] } {
  const rng = seeded('cinemahub-sample');
  const films = catalog.titles.filter((t) => t.kind === 'movie' && t.id.startsWith('demo:'));
  const shuffled = shuffle(films, rng);
  const watched = shuffled.slice(0, 48);
  const want = shuffled.slice(48, 62);
  const entries: LibraryEntry[] = [];
  const now = new Date(`${today}T12:00:00Z`);

  watched.forEach((t, i) => {
    const e = newEntry(t.id, new Date(now.getTime() - (i + 20) * 86400000 * 4));
    const base = primaryRating(t) ? ratingOutOf10(primaryRating(t)!) : 7;
    const rating = Math.max(3, Math.min(10, Math.round((base + (rng() - 0.45) * 2.4) * 2) / 2));
    // spread viewings across ~2 years with a few consecutive-day runs so streaks exist
    const daysAgo = Math.floor(i * 14 + rng() * 10) + (i < 5 ? 0 : 2);
    const dates = [addDays(today, -daysAgo)];
    if (rng() < 0.15) dates.push(addDays(today, -Math.floor(rng() * 200) - 30));
    const views = dates.sort().map((d, j) => ({ id: `sample_${i}_${j}`, date: d, service: j === 0 && rng() < 0.5 ? ['Netflix', 'Neon', 'Disney+', 'Prime Video', 'TVNZ+'][Math.floor(rng() * 5)] : undefined }));
    entries.push({ ...e, lists: ['watched', ...(rating >= 9 ? ['favourite' as const] : [])], rating, views, tags: [SAMPLE_TAG], priority: 0 });
  });
  want.forEach((t, i) => entries.push({ ...newEntry(t.id, new Date(now.getTime() - i * 86400000 * 9)), lists: ['want'], priority: i % 4, tags: [SAMPLE_TAG] }));

  // Start the fictional drama so "Continue watching" and upcoming episodes have something to show.
  const progress: EpisodeProgress[] = [];
  const hl = catalog.get('demo:tv-harbour-lights');
  if (hl?.seasons) {
    entries.push({ ...newEntry(hl.id, now), lists: ['watching'], tags: [SAMPLE_TAG], rating: null });
    let n = 0;
    for (const s of hl.seasons) for (const ep of s.episodes) {
      if (ep.airDate && ep.airDate <= today && n < 11) {
        progress.push({ key: `${hl.id}#${epKey(ep.season, ep.number)}`, titleId: hl.id, season: ep.season, episode: ep.number, watchedAt: addDays(today, -(30 - n * 2)) });
        n++;
      }
    }
  }
  return { entries, progress };
}
