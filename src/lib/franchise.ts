import type { Catalog } from './catalog';
import { primaryRating, ratingOutOf10 } from './catalog';
import { isWatched } from './library';
import type { LibraryEntry, Title } from './types';

export interface FranchiseSummary {
  id: string; name: string; releaseOrder: Title[]; storyOrder: Title[] | null; storyOrderDocumented: boolean; storyDiffersFromRelease: boolean;
  watched: Title[]; remaining: Title[]; totalMinutes: number; remainingMinutes: number; unknownRuntime: number;
  ratingByProvider: { provider: string; average: number; scale: number; count: number }[];
  boxOffice: { title: string; revenue: number }[]; boxOfficeMissing: string[];
  timeline: { year: number; titles: Title[] }[];
  recommended: { order: Title[]; kind: 'release' | 'story'; explanation: string };
}

/** Summarise a collection. Ratings are averaged only within one provider; revenue is shown as-is with missing values listed, never zero-filled. */
export function franchiseSummary(id: string, catalog: Catalog, entries: LibraryEntry[]): FranchiseSummary | null {
  const c = catalog.collections.get(id);
  const release = catalog.collectionTitles(id);
  if (!release.length) return null;
  const em = new Map(entries.map((e) => [e.titleId, e]));
  const watched = release.filter((t) => isWatched(em.get(t.id)));
  const remaining = release.filter((t) => !isWatched(em.get(t.id)));
  const documented = release.every((t) => t.storyOrder != null);
  const story = documented ? [...release].sort((a, b) => a.storyOrder! - b.storyOrder!) : null;
  const differs = !!story && story.some((t, i) => t.id !== release[i]!.id);

  const byProv = new Map<string, { sum: number; n: number; scale: number }>();
  for (const t of release) {
    const r = primaryRating(t);
    if (!r) continue;
    const k = `${r.provider}|${r.scale}`;
    const x = byProv.get(k) ?? { sum: 0, n: 0, scale: r.scale };
    x.sum += r.score; x.n++; byProv.set(k, x);
  }
  const ratingByProvider = [...byProv.entries()].map(([k, x]) => ({ provider: k.split('|')[0]!, average: Math.round((x.sum / x.n) * 100) / 100, scale: x.scale, count: x.n }));

  const years = new Map<number, Title[]>();
  for (const t of release) if (t.year) years.set(t.year, [...(years.get(t.year) ?? []), t]);

  const sum = (ts: Title[]) => ts.reduce((a, t) => a + (t.runtime ?? 0), 0);
  let recommended: FranchiseSummary['recommended'];
  if (story && differs) {
    recommended = {
      kind: 'release', order: release,
      explanation: 'Release order is recommended for a first viewing: it preserves the reveals and pacing the filmmakers intended, and later films often assume you already know the earlier ones. ' +
        'Story (chronological) order is documented for this franchise and works well for a rewatch once you know how it ends.',
    };
  } else {
    recommended = { kind: 'release', order: release, explanation: 'Release order. Story order matches release order here (or is not documented), so there is no better alternative.' };
  }
  return {
    id, name: c?.name ?? id, releaseOrder: release, storyOrder: story, storyOrderDocumented: documented, storyDiffersFromRelease: differs,
    watched, remaining, totalMinutes: sum(release), remainingMinutes: sum(remaining), unknownRuntime: release.filter((t) => !t.runtime).length,
    ratingByProvider,
    boxOffice: release.filter((t) => t.revenue != null).map((t) => ({ title: t.title, revenue: t.revenue! })),
    boxOfficeMissing: release.filter((t) => t.revenue == null).map((t) => t.title),
    timeline: [...years.entries()].sort((a, b) => a[0] - b[0]).map(([year, titles]) => ({ year, titles })),
    recommended,
  };
}

export function allFranchises(catalog: Catalog, entries: LibraryEntry[]): FranchiseSummary[] {
  return [...catalog.collections.keys()].map((id) => franchiseSummary(id, catalog, entries)).filter((f): f is FranchiseSummary => !!f && f.releaseOrder.length >= 2)
    .sort((a, b) => b.watched.length / b.releaseOrder.length - a.watched.length / a.releaseOrder.length || a.name.localeCompare(b.name));
}

export { ratingOutOf10 };
