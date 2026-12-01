import type { Catalog } from './catalog';
import { decadeOf } from './catalog';
import { isWatched } from './library';
import type { LibraryEntry } from './types';

export const TIERS = ['S', 'A', 'B', 'C', 'D', 'F'] as const;
export type Tier = (typeof TIERS)[number];

export interface RankItem { id: string; label: string; sublabel?: string; hue: number; titleId?: string }
export interface EloState { ratings: Record<string, number>; games: Record<string, number>; history: { a: string; b: string; winner: string | 'skip' }[] }
export interface TierState { tiers: Record<Tier | 'unranked', string[]> }
export interface RankingState { scope: string; elo: EloState; tierList: TierState }

export const emptyElo = (): EloState => ({ ratings: {}, games: {}, history: [] });
export const emptyTiers = (): TierState => ({ tiers: { S: [], A: [], B: [], C: [], D: [], F: [], unranked: [] } });
export const emptyRanking = (scope: string): RankingState => ({ scope, elo: emptyElo(), tierList: emptyTiers() });

const START = 1500;

export const expected = (ra: number, rb: number) => 1 / (1 + 10 ** ((rb - ra) / 400));

/** Elo update. K shrinks as an item accumulates comparisons so early answers move the ranking quickly and later ones refine it. */
export function recordComparison(s: EloState, a: string, b: string, winner: string | 'skip'): EloState {
  if (a === b) throw new Error('Cannot compare an item with itself');
  const history = [...s.history, { a, b, winner }];
  if (winner === 'skip') return { ...s, history };
  if (winner !== a && winner !== b) throw new Error('Winner must be one of the compared items');
  const ra = s.ratings[a] ?? START, rb = s.ratings[b] ?? START;
  const ga = s.games[a] ?? 0, gb = s.games[b] ?? 0;
  const k = (g: number) => Math.max(12, 40 - g * 3);
  const sa = winner === a ? 1 : 0;
  const ea = expected(ra, rb);
  return {
    ratings: { ...s.ratings, [a]: ra + k(ga) * (sa - ea), [b]: rb + k(gb) * ((1 - sa) - (1 - ea)) },
    games: { ...s.games, [a]: ga + 1, [b]: gb + 1 },
    history,
  };
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Pick the most informative unseen pair: similar ratings, few comparisons. Returns null once every pair has been judged. */
export function nextPair(ids: string[], s: EloState, rng: () => number = Math.random): [string, string] | null {
  if (ids.length < 2) return null;
  const seen = new Set(s.history.map((h) => pairKey(h.a, h.b)));
  let best: { pair: [string, string]; cost: number } | null = null;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i]!, b = ids[j]!;
    if (seen.has(pairKey(a, b))) continue;
    const cost = Math.abs((s.ratings[a] ?? START) - (s.ratings[b] ?? START)) + ((s.games[a] ?? 0) + (s.games[b] ?? 0)) * 12 + rng() * 6;
    if (!best || cost < best.cost) best = { pair: rng() > 0.5 ? [a, b] : [b, a], cost };
  }
  return best?.pair ?? null;
}

export function eloOrder(ids: string[], s: EloState): { id: string; rating: number; games: number }[] {
  return ids.map((id) => ({ id, rating: Math.round(s.ratings[id] ?? START), games: s.games[id] ?? 0 }))
    .sort((a, b) => b.rating - a.rating || b.games - a.games || a.id.localeCompare(b.id));
}

/** Confidence in the ordering: fraction of items with at least 3 comparisons. */
export const eloConfidence = (ids: string[], s: EloState) => (ids.length ? ids.filter((i) => (s.games[i] ?? 0) >= 3).length / ids.length : 0);

// ---- tier lists ----

export function moveToTier(state: TierState, id: string, tier: Tier | 'unranked', index?: number): TierState {
  const tiers = Object.fromEntries(Object.entries(state.tiers).map(([k, v]) => [k, v.filter((x) => x !== id)])) as TierState['tiers'];
  const list = [...tiers[tier]];
  list.splice(index == null ? list.length : Math.max(0, Math.min(index, list.length)), 0, id);
  tiers[tier] = list;
  return { tiers };
}

/** Keep the tier list consistent with the candidate set: drop removed items, add new ones to "unranked". */
export function syncTiers(state: TierState, ids: string[]): TierState {
  const valid = new Set(ids);
  const placed = new Set<string>();
  const tiers = Object.fromEntries(Object.entries(state.tiers).map(([k, v]) => [k, v.filter((x) => valid.has(x) && !placed.has(x) && (placed.add(x), true))])) as TierState['tiers'];
  for (const id of ids) if (!placed.has(id)) tiers.unranked.push(id);
  return { tiers };
}

export const tierOrder = (s: TierState) => TIERS.flatMap((t) => s.tiers[t]);

// ---- candidate scopes ----

export type RankScope = string; // films | tv | actors | directors | franchises | soundtracks | animated | genre:X | decade:1990 | year:1999

export function candidatesFor(scope: RankScope, catalog: Catalog, entries: LibraryEntry[], opts: { watchedOnly?: boolean } = {}): RankItem[] {
  const em = new Map(entries.map((e) => [e.titleId, e]));
  const keep = (id: string) => !opts.watchedOnly || isWatched(em.get(id));
  const films = catalog.titles.filter((t) => t.kind === 'movie' && keep(t.id));
  const asItem = (t: (typeof films)[number], suffix = ''): RankItem => ({ id: t.id, titleId: t.id, label: t.title + suffix, sublabel: t.year ? String(t.year) : undefined, hue: t.hue });
  const [kind, arg] = scope.split(':') as [string, string | undefined];
  switch (kind) {
    case 'films': return films.map((t) => asItem(t));
    case 'tv': return catalog.titles.filter((t) => t.kind === 'tv' && keep(t.id)).map((t) => asItem(t));
    case 'animated': return films.filter((t) => t.genres.includes('Animation')).map((t) => asItem(t));
    case 'soundtracks': return films.map((t) => ({ ...asItem(t), sublabel: `Soundtrack · ${t.year ?? ''}`.trim() }));
    case 'genre': return films.filter((t) => arg && t.genres.includes(arg)).map((t) => asItem(t));
    case 'decade': return films.filter((t) => t.year && decadeOf(t.year) === Number(arg)).map((t) => asItem(t));
    case 'year': return films.filter((t) => t.year === Number(arg)).map((t) => asItem(t));
    case 'franchises': {
      const out: RankItem[] = [];
      for (const [id, c] of catalog.collections) { const n = catalog.collectionTitles(id).length; if (n >= 2) out.push({ id: `collection:${id}`, label: c.name, sublabel: `${n} films`, hue: catalog.collectionTitles(id)[0]?.hue ?? 200 }); }
      return out;
    }
    case 'actors': case 'directors': {
      const role = kind === 'actors' ? 'cast' : 'director';
      const items: RankItem[] = [];
      for (const p of catalog.people.values()) {
        const n = p.roles.filter((r) => r.role === role).length;
        if (n >= (kind === 'actors' ? 3 : 2)) items.push({ id: p.id, label: p.name, sublabel: `${n} titles`, hue: (p.name.length * 37) % 360 });
      }
      return items.sort((a, b) => a.label.localeCompare(b.label));
    }
    default: return [];
  }
}
