import type { Catalog } from './catalog';
import { isWatched } from './library';
import type { LibraryEntry, Title } from './types';

export type PathStep = { type: 'person'; id: string; name: string } | { type: 'title'; id: string; title: string; year?: number };

/** Adjacency over the bipartite person↔title graph. Directors, writers and cast all count as being "in" a film. */
function adjacency(catalog: Catalog) {
  const personToTitles = new Map<string, string[]>();
  const titleToPeople = new Map<string, string[]>();
  for (const t of catalog.titles) {
    const ids = [...new Set([...t.directors, ...t.writers, ...t.cast].map((c) => c.personId))];
    titleToPeople.set(t.id, ids);
    for (const p of ids) personToTitles.set(p, [...(personToTitles.get(p) ?? []), t.id]);
  }
  return { personToTitles, titleToPeople };
}

/** Breadth-first shortest connection between two people through shared films. Returns null when no connection exists. */
export function shortestConnection(catalog: Catalog, fromId: string, toId: string): PathStep[] | null {
  if (!catalog.people.has(fromId) || !catalog.people.has(toId)) return null;
  const person = (id: string): PathStep => ({ type: 'person', id, name: catalog.people.get(id)!.name });
  if (fromId === toId) return [person(fromId)];
  const { personToTitles, titleToPeople } = adjacency(catalog);
  const prev = new Map<string, { via: string; film: string } | null>([[fromId, null]]);
  const queue = [fromId];
  while (queue.length) {
    const p = queue.shift()!;
    for (const film of personToTitles.get(p) ?? []) {
      for (const q of titleToPeople.get(film) ?? []) {
        if (prev.has(q)) continue;
        prev.set(q, { via: p, film });
        if (q === toId) {
          const steps: PathStep[] = [person(q)];
          let cur = q;
          while (prev.get(cur)) {
            const { via, film: f } = prev.get(cur)!;
            const t = catalog.get(f)!;
            steps.unshift({ type: 'title', id: f, title: t.title, year: t.year });
            steps.unshift(person(via));
            cur = via;
          }
          return steps;
        }
        queue.push(q);
      }
    }
  }
  return null;
}

export const degrees = (path: PathStep[] | null) => (path ? Math.floor((path.length - 1) / 2) : null);

export interface Collaborator { personId: string; name: string; films: Title[] }

export function collaborators(catalog: Catalog, personId: string, limit = 12): Collaborator[] {
  const films = catalog.filmography(personId).map((f) => f.title);
  const m = new Map<string, Collaborator>();
  for (const t of films) {
    for (const c of [...t.directors, ...t.writers, ...t.cast.slice(0, 8)]) {
      if (c.personId === personId) continue;
      const x = m.get(c.personId) ?? { personId: c.personId, name: c.name, films: [] };
      if (!x.films.includes(t)) x.films.push(t);
      m.set(c.personId, x);
    }
  }
  return [...m.values()].sort((a, b) => b.films.length - a.films.length || a.name.localeCompare(b.name)).slice(0, limit);
}

export interface NetNode { id: string; label: string; type: 'person' | 'title'; weight: number; watched?: boolean }
export interface NetLink { source: string; target: string }

/** Ego network around a person (or title) to a given depth, capped so the force layout stays legible. */
export function egoNetwork(catalog: Catalog, centerId: string, entries: LibraryEntry[] = [], depth = 2, maxNodes = 70): { nodes: NetNode[]; links: NetLink[] } {
  const watched = new Set(entries.filter(isWatched).map((e) => e.titleId));
  const nodes = new Map<string, NetNode>();
  const links: NetLink[] = [];
  const addPerson = (id: string) => { const p = catalog.people.get(id); if (p && !nodes.has(id)) nodes.set(id, { id, label: p.name, type: 'person', weight: p.roles.length }); return !!p; };
  const addTitle = (t: Title) => { if (!nodes.has(t.id)) nodes.set(t.id, { id: t.id, label: t.title, type: 'title', weight: 1, watched: watched.has(t.id) }); };
  const seen = new Set<string>();
  let frontier: string[] = [];
  if (catalog.people.has(centerId)) { addPerson(centerId); frontier = [centerId]; }
  else if (catalog.get(centerId)) { addTitle(catalog.get(centerId)!); frontier = [centerId]; }
  for (let d = 0; d < depth && frontier.length; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (nodes.get(id)?.type === 'person') {
        const films = catalog.filmography(id).map((f) => f.title).sort((a, b) => (b.ratings[0]?.score ?? 0) - (a.ratings[0]?.score ?? 0));
        for (const t of films.slice(0, d === 0 ? 14 : 4)) { if (nodes.size >= maxNodes) break; addTitle(t); links.push({ source: id, target: t.id }); next.push(t.id); }
      } else {
        const t = catalog.get(id)!;
        const crew = [...t.directors, ...t.writers.slice(0, 1), ...t.cast.slice(0, d === 0 ? 8 : 3)];
        for (const c of crew) { if (nodes.size >= maxNodes && !nodes.has(c.personId)) break; if (addPerson(c.personId)) { links.push({ source: id, target: c.personId }); next.push(c.personId); } }
      }
    }
    frontier = next;
  }
  const ids = new Set(nodes.keys());
  const uniq = new Map(links.filter((l) => ids.has(l.source) && ids.has(l.target)).map((l) => [`${l.source}>${l.target}`, l]));
  return { nodes: [...nodes.values()], links: [...uniq.values()] };
}

// ---- filmography completion ----

export interface Challenge { id: string; personId: string; name: string; role: 'director' | 'cast'; total: number; watched: number; remaining: Title[]; percent: number }

export function filmographyProgress(catalog: Catalog, personId: string, role: 'director' | 'cast' | 'any', entries: LibraryEntry[]): Challenge | null {
  const p = catalog.people.get(personId);
  if (!p) return null;
  const em = new Map(entries.map((e) => [e.titleId, e]));
  const films = catalog.filmography(personId).filter((f) => f.title.kind === 'movie' && (role === 'any' || f.roles.includes(role))).map((f) => f.title);
  const watched = films.filter((t) => isWatched(em.get(t.id)));
  return { id: `${role}:${personId}`, personId, name: p.name, role: role === 'cast' ? 'cast' : 'director', total: films.length, watched: watched.length, remaining: films.filter((t) => !isWatched(em.get(t.id))), percent: films.length ? Math.round((watched.length / films.length) * 100) : 0 };
}

export function suggestedChallenges(catalog: Catalog, entries: LibraryEntry[], limit = 8): Challenge[] {
  const out: Challenge[] = [];
  for (const p of catalog.people.values()) {
    const dirCount = p.roles.filter((r) => r.role === 'director').length;
    if (dirCount >= 3) { const c = filmographyProgress(catalog, p.id, 'director', entries); if (c) out.push(c); }
  }
  return out.sort((a, b) => (b.percent > 0 && b.percent < 100 ? 1 : 0) - (a.percent > 0 && a.percent < 100 ? 1 : 0) || b.percent - a.percent || b.total - a.total).slice(0, limit);
}
