import type { Catalog } from './catalog';
import { primaryRating, ratingOutOf10 } from './catalog';
import { sameMonthDay } from './dates';
import { seriesProgress } from './episodes';
import { isWatched } from './library';
import type { Availability, DashboardCardId, EpisodeProgress, Episode, LibraryEntry, Settings, Title } from './types';
import { DASHBOARD_CARDS } from './types';

/** Normalise a saved layout: drop unknown cards, append newly added ones, keep user order and enabled flags. */
export function normaliseLayout(saved: Settings['dashboard'] | undefined): Settings['dashboard'] {
  const known = new Set<string>(DASHBOARD_CARDS);
  const kept = (saved ?? []).filter((c, i, a) => known.has(c.id) && a.findIndex((x) => x.id === c.id) === i);
  const have = new Set(kept.map((c) => c.id));
  return [...kept, ...DASHBOARD_CARDS.filter((id) => !have.has(id)).map((id) => ({ id, enabled: true }))];
}

export function moveCard(layout: Settings['dashboard'], id: DashboardCardId, dir: -1 | 1): Settings['dashboard'] {
  const i = layout.findIndex((c) => c.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= layout.length) return layout;
  const next = [...layout];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

export const toggleCard = (layout: Settings['dashboard'], id: DashboardCardId): Settings['dashboard'] => layout.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));

export interface OnThisDay { title: Title; yearsAgo: number; date: string }

/** Films whose recorded full release date falls on today's month/day. Titles with year-only data are never guessed. */
export function onThisDay(catalog: Catalog, today: string): OnThisDay[] {
  const y = Number(today.slice(0, 4));
  return catalog.titles.filter((t) => t.releaseDate && t.releaseDate.length === 10 && sameMonthDay(t.releaseDate, today))
    .map((t) => ({ title: t, yearsAgo: y - Number(t.releaseDate!.slice(0, 4)), date: t.releaseDate! })).filter((x) => x.yearsAgo > 0).sort((a, b) => b.yearsAgo - a.yearsAgo);
}

/** If nothing was released today, the next few anniversaries so the card is still useful. */
export function nextAnniversaries(catalog: Catalog, today: string, limit = 4): (OnThisDay & { inDays: number })[] {
  const y = Number(today.slice(0, 4));
  const t0 = Date.UTC(y, Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
  return catalog.titles.filter((t) => t.releaseDate && t.releaseDate.length === 10).map((t) => {
    const [, m, d] = t.releaseDate!.split('-').map(Number);
    let when = Date.UTC(y, m! - 1, d!);
    if (when < t0) when = Date.UTC(y + 1, m! - 1, d!);
    const inDays = Math.round((when - t0) / 86400000);
    return { title: t, yearsAgo: new Date(when).getUTCFullYear() - Number(t.releaseDate!.slice(0, 4)), date: t.releaseDate!, inDays };
  }).filter((x) => x.inDays > 0).sort((a, b) => a.inDays - b.inDays).slice(0, limit);
}

export interface ContinueItem { title: Title; next: Episode; percent: number }

export function continueWatching(catalog: Catalog, entries: LibraryEntry[], progress: EpisodeProgress[], today: string): ContinueItem[] {
  const out: ContinueItem[] = [];
  for (const e of entries) {
    const t = catalog.get(e.titleId);
    if (!t || t.kind !== 'tv' || e.lists.includes('abandoned')) continue;
    const p = seriesProgress(t, progress, today);
    if (p.watched > 0 && p.next) out.push({ title: t, next: p.next, percent: p.percent });
  }
  return out.sort((a, b) => b.percent - a.percent);
}

export function upcomingEpisodes(catalog: Catalog, entries: LibraryEntry[], progress: EpisodeProgress[], today: string, days = 60): { title: Title; episode: Episode }[] {
  const out: { title: Title; episode: Episode }[] = [];
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  const tracked = new Set(entries.filter((e) => e.lists.includes('watching') || e.lists.includes('want') || progress.some((p) => p.titleId === e.titleId)).map((e) => e.titleId));
  for (const t of catalog.titles) {
    if (t.kind !== 'tv' || !tracked.has(t.id)) continue;
    for (const ep of seriesProgress(t, progress, today).upcoming) if (ep.airDate! <= limit) out.push({ title: t, episode: ep });
  }
  return out.sort((a, b) => a.episode.airDate!.localeCompare(b.episode.airDate!));
}

export function highestRatedUnwatched(catalog: Catalog, entries: LibraryEntry[], limit = 8): Title[] {
  const em = new Map(entries.map((e) => [e.titleId, e]));
  return catalog.titles.filter((t) => t.kind === 'movie' && !isWatched(em.get(t.id)) && primaryRating(t))
    .sort((a, b) => ratingOutOf10(primaryRating(b)!) - ratingOutOf10(primaryRating(a)!) || a.title.localeCompare(b.title)).slice(0, limit);
}

/** Streaming changes are only reported from stored availability records; there is no inference. */
export function newOnServices(avail: Map<string, Availability>, services: string[], since: string): { titleId: string; service: string }[] {
  const out: { titleId: string; service: string }[] = [];
  for (const a of avail.values()) if (a.updatedAt >= since) for (const o of a.offers) if (services.includes(o.service) && o.type === 'subscription') out.push({ titleId: a.titleId, service: o.service });
  return out;
}
