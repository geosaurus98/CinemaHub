import { decadeOf, normaliseText, primaryRating, ratingOutOf10 } from './catalog';
import type { Availability, LibraryEntry, ListKey, Title } from './types';

export interface Filters {
  q: string;
  kind: 'any' | 'movie' | 'tv';
  genres: string[]; // any-of
  decades: number[]; // any-of
  maxRuntime?: number; minRuntime?: number;
  minRating: number; // external, normalised to /10 within the title's own provider
  minPersonal: number; // personal rating (library)
  director: string; actor: string; // personId or ''
  languages: string[]; countries: string[]; services: string[];
  list: ListKey | 'any' | 'none'; // none = not in library
  priority: number; // minimum priority
  addedFrom?: string; addedTo?: string; // YYYY-MM-DD
  tag: string;
  watched: 'any' | 'yes' | 'no';
  sort: 'relevance' | 'title' | 'year-desc' | 'year-asc' | 'rating' | 'runtime' | 'added' | 'personal';
}

export const emptyFilters = (): Filters => ({
  q: '', kind: 'any', genres: [], decades: [], minRating: 0, minPersonal: 0, director: '', actor: '', languages: [], countries: [], services: [],
  list: 'any', priority: 0, tag: '', watched: 'any', sort: 'relevance',
});

export interface FilterCtx { entries: Map<string, LibraryEntry>; availability: Map<string, Availability> }

export function filterTitles(titles: Title[], f: Filters, ctx: FilterCtx): Title[] {
  const q = normaliseText(f.q);
  const out = titles.filter((t) => {
    const e = ctx.entries.get(t.id);
    if (f.kind !== 'any' && t.kind !== f.kind) return false;
    if (q && !normaliseText(t.title).includes(q) && !(t.originalTitle && normaliseText(t.originalTitle).includes(q)) && !t.cast.some((c) => normaliseText(c.name).includes(q)) && !t.directors.some((d) => normaliseText(d.name).includes(q))) return false;
    if (f.genres.length && !f.genres.some((g) => t.genres.includes(g))) return false;
    if (f.decades.length && (!t.year || !f.decades.includes(decadeOf(t.year)))) return false;
    if (f.maxRuntime != null && (!t.runtime || t.runtime > f.maxRuntime)) return false;
    if (f.minRuntime != null && (!t.runtime || t.runtime < f.minRuntime)) return false;
    if (f.minRating > 0) { const r = primaryRating(t); if (!r || ratingOutOf10(r) < f.minRating) return false; }
    if (f.director && !t.directors.some((d) => d.personId === f.director)) return false;
    if (f.actor && !t.cast.some((c) => c.personId === f.actor)) return false;
    if (f.languages.length && !t.languages.some((l) => f.languages.includes(l))) return false;
    if (f.countries.length && !t.countries.some((c) => f.countries.includes(c))) return false;
    if (f.services.length) {
      const a = ctx.availability.get(t.id);
      if (!a || !a.offers.some((o) => f.services.includes(o.service) && ['subscription', 'free', 'ads'].includes(o.type))) return false; // unknown ≠ available
    }
    if (f.list === 'none') { if (e) return false; }
    else if (f.list !== 'any' && !e?.lists.includes(f.list)) return false;
    if (f.minPersonal > 0 && (e?.rating ?? 0) < f.minPersonal) return false;
    if (f.priority > 0 && (e?.priority ?? 0) < f.priority) return false;
    if (f.addedFrom && (!e || e.addedAt.slice(0, 10) < f.addedFrom)) return false;
    if (f.addedTo && (!e || e.addedAt.slice(0, 10) > f.addedTo)) return false;
    if (f.tag && !e?.tags.includes(f.tag.toLowerCase())) return false;
    if (f.watched === 'yes' && !(e && (e.views.length || e.lists.includes('watched')))) return false;
    if (f.watched === 'no' && e && (e.views.length || e.lists.includes('watched'))) return false;
    return true;
  });
  return sortTitles(out, f.sort, ctx, q);
}

export function sortTitles(ts: Title[], sort: Filters['sort'], ctx: FilterCtx, q = ''): Title[] {
  const r10 = (t: Title) => { const r = primaryRating(t); return r ? ratingOutOf10(r) : -1; };
  const cmp: Record<Filters['sort'], (a: Title, b: Title) => number> = {
    relevance: (a, b) => (q ? Number(normaliseText(b.title).startsWith(q)) - Number(normaliseText(a.title).startsWith(q)) : 0) || r10(b) - r10(a) || a.title.localeCompare(b.title),
    title: (a, b) => a.title.localeCompare(b.title),
    'year-desc': (a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title),
    'year-asc': (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title),
    rating: (a, b) => r10(b) - r10(a) || a.title.localeCompare(b.title),
    runtime: (a, b) => (a.runtime ?? 9999) - (b.runtime ?? 9999),
    added: (a, b) => (ctx.entries.get(b.id)?.addedAt ?? '').localeCompare(ctx.entries.get(a.id)?.addedAt ?? ''),
    personal: (a, b) => (ctx.entries.get(b.id)?.rating ?? -1) - (ctx.entries.get(a.id)?.rating ?? -1) || a.title.localeCompare(b.title),
  };
  return [...ts].sort(cmp[sort]);
}

export interface Facets { genres: string[]; decades: number[]; languages: string[]; countries: string[]; directors: { id: string; name: string }[]; actors: { id: string; name: string }[]; tags: string[] }

export function facetsOf(titles: Title[], entries: LibraryEntry[] = []): Facets {
  const genres = new Set<string>(), decades = new Set<number>(), languages = new Set<string>(), countries = new Set<string>();
  const dirs = new Map<string, { name: string; n: number }>(), actors = new Map<string, { name: string; n: number }>();
  for (const t of titles) {
    t.genres.forEach((g) => genres.add(g)); t.languages.forEach((l) => languages.add(l)); t.countries.forEach((c) => countries.add(c));
    if (t.year) decades.add(decadeOf(t.year));
    for (const d of t.directors) dirs.set(d.personId, { name: d.name, n: (dirs.get(d.personId)?.n ?? 0) + 1 });
    for (const a of t.cast.slice(0, 5)) actors.set(a.personId, { name: a.name, n: (actors.get(a.personId)?.n ?? 0) + 1 });
  }
  const top = (m: Map<string, { name: string; n: number }>, min: number) => [...m.entries()].filter(([, v]) => v.n >= min).sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name)).slice(0, 80).map(([id, v]) => ({ id, name: v.name }));
  return {
    genres: [...genres].sort(), decades: [...decades].sort((a, b) => a - b), languages: [...languages].sort(), countries: [...countries].sort(),
    directors: top(dirs, 2), actors: top(actors, 2), tags: [...new Set(entries.flatMap((e) => e.tags))].sort(),
  };
}
