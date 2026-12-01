import type { Collection, Credit, Person, Title } from './types';

export interface PersonRole { titleId: string; role: 'director' | 'writer' | 'cast' }
export interface PersonInfo extends Person { roles: PersonRole[] }

/** Pure, in-memory index over a set of titles (demo + cached provider results + imported stubs). */
export class Catalog {
  readonly titles: Title[];
  readonly byId = new Map<string, Title>();
  readonly people = new Map<string, PersonInfo>();
  readonly collections = new Map<string, Collection>();

  constructor(titles: Title[], collections: Collection[] = []) {
    this.titles = titles;
    for (const c of collections) this.collections.set(c.id, c);
    for (const t of titles) {
      this.byId.set(t.id, t);
      const add = (cs: Credit[], role: PersonRole['role']) => {
        for (const c of cs) {
          const p = this.people.get(c.personId) ?? { id: c.personId, name: c.name, roles: [] };
          if (!p.roles.some((r) => r.titleId === t.id && r.role === role)) p.roles.push({ titleId: t.id, role });
          this.people.set(c.personId, p);
        }
      };
      add(t.directors, 'director'); add(t.writers, 'writer'); add(t.cast, 'cast');
    }
  }

  get(id: string): Title | undefined { return this.byId.get(id); }

  filmography(personId: string): { title: Title; roles: PersonRole['role'][] }[] {
    const p = this.people.get(personId);
    if (!p) return [];
    const m = new Map<string, PersonRole['role'][]>();
    for (const r of p.roles) m.set(r.titleId, [...(m.get(r.titleId) ?? []), r.role]);
    return [...m.entries()]
      .map(([id, roles]) => ({ title: this.byId.get(id)!, roles }))
      .filter((x) => x.title)
      .sort((a, b) => (a.title.year ?? 0) - (b.title.year ?? 0));
  }

  collectionTitles(collectionId: string): Title[] {
    return this.titles.filter((t) => t.collectionId === collectionId).sort((a, b) => (a.collectionOrder ?? 0) - (b.collectionOrder ?? 0));
  }

  /** Related titles ranked by explainable overlap: same collection, director, cast, genre. */
  related(id: string, limit = 8): { title: Title; reasons: string[]; score: number }[] {
    const t = this.byId.get(id);
    if (!t) return [];
    const dirs = new Set(t.directors.map((d) => d.personId));
    const cast = new Set(t.cast.map((c) => c.personId));
    const genres = new Set(t.genres);
    const out: { title: Title; reasons: string[]; score: number }[] = [];
    for (const o of this.titles) {
      if (o.id === id) continue;
      const reasons: string[] = [];
      let score = 0;
      if (t.collectionId && o.collectionId === t.collectionId) { score += 6; reasons.push('Same franchise'); }
      const d = o.directors.filter((x) => dirs.has(x.personId));
      if (d.length) { score += 4; reasons.push(`Directed by ${d[0]!.name}`); }
      const c = o.cast.filter((x) => cast.has(x.personId));
      if (c.length) { score += Math.min(3, c.length) * 1.5; reasons.push(`Shares ${c.slice(0, 2).map((x) => x.name).join(' & ')}`); }
      const g = o.genres.filter((x) => genres.has(x));
      if (g.length >= 2) { score += g.length * 0.5; reasons.push(`Genres: ${g.slice(0, 3).join(', ')}`); }
      if (score >= 2.5 && o.kind === t.kind) out.push({ title: o, reasons, score });
    }
    return out.sort((a, b) => b.score - a.score || (a.title.year ?? 0) - (b.title.year ?? 0)).slice(0, limit);
  }

  search(q: string, limit = 50): Title[] {
    const n = normaliseText(q);
    if (!n) return [];
    const scored: { t: Title; s: number }[] = [];
    for (const t of this.titles) {
      const nt = normaliseText(t.title);
      let s = 0;
      if (nt === n) s = 100;
      else if (nt.startsWith(n)) s = 80;
      else if (nt.includes(n)) s = 60;
      else if (t.originalTitle && normaliseText(t.originalTitle).includes(n)) s = 50;
      else if (t.directors.some((d) => normaliseText(d.name).includes(n))) s = 40;
      else if (t.cast.some((c) => normaliseText(c.name).includes(n))) s = 30;
      if (s) scored.push({ t, s: s + (t.ratings[0]?.score ?? 0) / 100 });
    }
    return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.t);
  }

  searchPeople(q: string, limit = 20): PersonInfo[] {
    const n = normaliseText(q);
    if (!n) return [];
    return [...this.people.values()].filter((p) => normaliseText(p.name).includes(n)).sort((a, b) => b.roles.length - a.roles.length).slice(0, limit);
  }
}

export function normaliseText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Primary external rating shown by default. Prefers real providers over demo values but never merges them. */
export function primaryRating(t: Title): { provider: string; score: number; scale: number; votes?: number } | undefined {
  const order = ['tmdb', 'imdb', 'tvmaze', 'demo'];
  for (const p of order) {
    const r = t.ratings.find((x) => x.provider === p);
    if (r) return r;
  }
  return t.ratings[0];
}

/** Provider rating normalised to 0-10 for ranking *within one provider's scale only*. */
export const ratingOutOf10 = (r: { score: number; scale: number }) => (r.score / r.scale) * 10;

export const PROVIDER_LABELS: Record<string, string> = {
  tmdb: 'TMDB user score', imdb: 'IMDb (via OMDb)', rottentomatoes: 'Rotten Tomatoes (via OMDb)', metacritic: 'Metacritic (via OMDb)',
  tvmaze: 'TVmaze', demo: 'Demo score (illustrative)',
};

export function regionName(code: string): string {
  try { return new Intl.DisplayNames(['en-NZ'], { type: 'region' }).of(code) ?? code; } catch { return code; }
}
export function languageName(code: string): string {
  try { return new Intl.DisplayNames(['en-NZ'], { type: 'language' }).of(code) ?? code; } catch { return code; }
}
export const decadeOf = (year: number) => Math.floor(year / 10) * 10;
