import { toCsv } from './csv';
import { nzDateKey } from './dates';
import type { LibraryEntry, ListKey, Title, View } from './types';

let counter = 0;
export const newId = (prefix = 'v') => `${prefix}_${Date.now().toString(36)}_${(counter++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export function newEntry(titleId: string, now: Date = new Date()): LibraryEntry {
  return { titleId, lists: [], customLists: [], rating: null, priority: 0, tags: [], notes: '', addedAt: now.toISOString(), views: [] };
}

export const isWatched = (e: LibraryEntry | undefined) => !!e && (e.views.length > 0 || e.lists.includes('watched'));
export const viewCount = (e: LibraryEntry | undefined) => (e ? Math.max(e.views.length, e.lists.includes('watched') ? 1 : 0) : 0);

export function lastViewDate(e: LibraryEntry): string | null {
  const dates = e.views.map((v) => v.date).filter((d): d is string => !!d).sort();
  return dates[dates.length - 1] ?? null;
}

export function toggleList(e: LibraryEntry, list: ListKey, on?: boolean): LibraryEntry {
  const has = e.lists.includes(list);
  const want = on ?? !has;
  if (want === has) return e;
  let lists = want ? [...e.lists, list] : e.lists.filter((l) => l !== list);
  // Status lists are mutually sensible: starting to watch / finishing removes "want"; marking watched removes "watching".
  if (want && (list === 'watched' || list === 'watching' || list === 'abandoned')) lists = lists.filter((l) => l !== 'want');
  if (want && list === 'watched') lists = lists.filter((l) => l !== 'watching');
  if (want && list === 'abandoned') lists = lists.filter((l) => l !== 'watching');
  return { ...e, lists };
}

export function addView(e: LibraryEntry, v: Partial<View> & { date?: string | null }): LibraryEntry {
  const view: View = { id: v.id ?? newId(), date: v.date === undefined ? nzDateKey() : v.date, rating: v.rating, service: v.service, note: v.note };
  const lists = e.lists.includes('watched') ? e.lists : toggleList(e, 'watched', true).lists;
  return { ...e, lists, views: [...e.views, view] };
}

export function removeView(e: LibraryEntry, viewId: string): LibraryEntry {
  const views = e.views.filter((v) => v.id !== viewId);
  return { ...e, views, lists: views.length ? e.lists : e.lists.filter((l) => l !== 'watched') };
}

export function setRating(e: LibraryEntry, rating: number | null): LibraryEntry {
  if (rating !== null && (rating < 0 || rating > 10 || Number.isNaN(rating))) throw new RangeError('Rating must be between 0 and 10');
  return { ...e, rating: rating === null ? null : Math.round(rating * 2) / 2 };
}

export function addTag(e: LibraryEntry, tag: string): LibraryEntry {
  const t = tag.trim().toLowerCase();
  return !t || e.tags.includes(t) ? e : { ...e, tags: [...e.tags, t] };
}

// ---- export ----

export const CSV_HEADERS = ['title', 'year', 'kind', 'lists', 'rating', 'priority', 'tags', 'notes', 'added_at', 'watched_dates', 'view_count', 'tmdb_id', 'imdb_id'];

export function exportCsv(entries: LibraryEntry[], titles: Map<string, Title>): string {
  return toCsv(
    CSV_HEADERS,
    entries.map((e) => {
      const t = titles.get(e.titleId);
      return [
        t?.title ?? e.titleId, t?.year ?? '', t?.kind ?? 'movie', e.lists.join('|'), e.rating ?? '', e.priority, e.tags.join('|'), e.notes,
        e.addedAt, e.views.map((v) => v.date ?? '').join('|'), viewCount(e), t?.provenance.ids.tmdb ?? '', t?.provenance.ids.imdb ?? '',
      ];
    }),
  );
}
