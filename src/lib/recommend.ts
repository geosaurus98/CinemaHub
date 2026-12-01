import type { Catalog } from './catalog';
import { decadeOf, primaryRating, ratingOutOf10 } from './catalog';
import { isWatched } from './library';
import type { Feedback, LibraryEntry, Settings, Title } from './types';

/**
 * Deterministic, explainable recommendations. Every score is a sum of named components so that the UI can say *why*.
 * No hidden model: the learned profile is returned to the user and can be adjusted via Settings.prefs.
 */

export interface Affinity { key: string; label: string; score: number; evidence: number }
export interface TasteProfile {
  genres: Affinity[]; directors: Affinity[]; actors: Affinity[]; decades: Affinity[]; languages: Affinity[];
  sampleSize: number; // number of watched titles contributing
}

/** How much a watched title says about taste: rating centred on 6.5 (0..10 scale), unrated viewing is mildly positive. */
export function signalFor(e: LibraryEntry): number {
  let s: number;
  if (e.rating != null) s = (e.rating - 6.5) / 3.5;
  else s = 0.25;
  if (e.lists.includes('favourite')) s += 0.5;
  if (e.lists.includes('abandoned')) s -= 0.8;
  if (e.lists.includes('rewatch')) s += 0.2;
  if (e.views.length > 1) s += 0.15 * Math.min(2, e.views.length - 1);
  return Math.max(-1, Math.min(1.5, s));
}

export function buildProfile(entries: LibraryEntry[], catalog: Pick<Catalog, 'get'>): TasteProfile {
  const acc = { genres: new Map<string, { label: string; sum: number; n: number }>(), directors: new Map<string, { label: string; sum: number; n: number }>(), actors: new Map<string, { label: string; sum: number; n: number }>(), decades: new Map<string, { label: string; sum: number; n: number }>(), languages: new Map<string, { label: string; sum: number; n: number }>() };
  const add = (m: typeof acc.genres, key: string, label: string, s: number) => {
    const x = m.get(key) ?? { label, sum: 0, n: 0 };
    x.sum += s; x.n++; m.set(key, x);
  };
  let sample = 0;
  for (const e of entries) {
    const abandoned = e.lists.includes('abandoned');
    if (!isWatched(e) && !abandoned) continue;
    const t = catalog.get(e.titleId);
    if (!t) continue;
    sample++;
    const s = signalFor(e);
    t.genres.forEach((g) => add(acc.genres, g, g, s));
    t.directors.forEach((d) => add(acc.directors, d.personId, d.name, s));
    t.cast.slice(0, 4).forEach((c) => add(acc.actors, c.personId, c.name, s));
    if (t.year) add(acc.decades, String(decadeOf(t.year)), `${decadeOf(t.year)}s`, s);
    t.languages.forEach((l) => add(acc.languages, l, l, s));
  }
  // Shrink toward zero with few observations so a single 10/10 does not dominate (add-2 smoothing).
  const finish = (m: typeof acc.genres): Affinity[] =>
    [...m.entries()].map(([key, x]) => ({ key, label: x.label, score: Math.round((x.sum / (x.n + 2)) * 1000) / 1000, evidence: x.n })).sort((a, b) => b.score - a.score);
  return { genres: finish(acc.genres), directors: finish(acc.directors), actors: finish(acc.actors), decades: finish(acc.decades), languages: finish(acc.languages), sampleSize: sample };
}

export interface Reason { label: string; weight: number; kind: 'taste' | 'quality' | 'intent' | 'franchise' | 'novelty' | 'feedback' }
export interface Recommendation { title: Title; score: number; reasons: Reason[]; explanation: string }

export interface RecommendOptions {
  limit?: number; kind?: 'movie' | 'tv' | 'any'; settings?: Pick<Settings, 'prefs'>; feedback?: Feedback[];
  includeWatched?: boolean; // explicit rewatch request
  diversity?: number; // 0..1 penalty strength for repeating genre/director in the list
  exclude?: Set<string>;
}

const lookup = (list: Affinity[]) => new Map(list.map((a) => [a.key, a]));

export function scoreTitle(
  t: Title, profile: TasteProfile, entry: LibraryEntry | undefined, catalog: Catalog, entries: Map<string, LibraryEntry>, opts: RecommendOptions,
): { score: number; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const prefs = opts.settings?.prefs;
  const g = lookup(profile.genres), d = lookup(profile.directors), a = lookup(profile.actors), dec = lookup(profile.decades);
  const add = (label: string, weight: number, kind: Reason['kind']) => { if (Math.abs(weight) >= 0.05) reasons.push({ label, weight: Math.round(weight * 100) / 100, kind }); };

  // genre fit: mean of the two strongest genre affinities (a single mismatched genre should not sink an otherwise good fit)
  const gs = t.genres.map((x) => ({ name: x, aff: g.get(x) })).filter((x) => x.aff && x.aff.evidence >= 2).sort((x, y) => y.aff!.score - x.aff!.score);
  if (gs.length) {
    const top = gs.slice(0, 2);
    const w = (top.reduce((s, x) => s + x.aff!.score, 0) / top.length) * 3;
    add(w > 0 ? `You tend to enjoy ${top.map((x) => x.name).join(' & ')}` : `You rate ${top[0]!.name} below your average`, w, 'taste');
  }
  const dir = t.directors.map((x) => ({ x, aff: d.get(x.personId) })).filter((x) => x.aff && x.aff.evidence >= 1).sort((p, q) => q.aff!.score - p.aff!.score)[0];
  if (dir) add(dir.aff!.score > 0 ? `You liked other films by ${dir.x.name}` : `You were lukewarm on ${dir.x.name}'s other films`, dir.aff!.score * 3.5, 'taste');
  const cast = t.cast.slice(0, 5).map((x) => ({ x, aff: a.get(x.personId) })).filter((x) => x.aff && x.aff.evidence >= 2 && x.aff.score > 0.1).sort((p, q) => q.aff!.score - p.aff!.score)[0];
  if (cast) add(`Stars ${cast.x.name}, who features in films you rate highly`, cast.aff!.score * 1.5, 'taste');
  if (t.year) { const da = dec.get(String(decadeOf(t.year))); if (da && da.evidence >= 3) add(`From the ${decadeOf(t.year)}s, a decade you favour`, da.score * 1.0, 'taste'); }

  const pr = primaryRating(t);
  if (pr) add(`Rated ${pr.score.toFixed(1)}/${pr.scale} by ${pr.provider === 'demo' ? 'the demo dataset' : pr.provider.toUpperCase()}`, (ratingOutOf10(pr) - 6.5) * 0.6, 'quality');

  if (entry?.lists.includes('want')) add('Already on your watchlist', 0.6 + entry.priority * 0.25, 'intent');
  if (t.collectionId) {
    const prev = catalog.collectionTitles(t.collectionId).filter((x) => (x.collectionOrder ?? 0) < (t.collectionOrder ?? 0));
    const seenPrev = prev.filter((x) => isWatched(entries.get(x.id)));
    if (prev.length && seenPrev.length === prev.length) add(`Next in the ${catalog.collections.get(t.collectionId)?.name ?? 'series'} you have been watching`, 1.0, 'franchise');
    else if (prev.length && seenPrev.length === 0) add('Part of a franchise you have not started — consider starting at the beginning', -0.5, 'franchise');
  }
  // novelty: gently reward unfamiliar directors/genres so the list does not become a mirror
  const unseenDirector = t.directors.length > 0 && t.directors.every((x) => !d.get(x.personId));
  if (unseenDirector && (pr ? ratingOutOf10(pr) >= 7.5 : false)) add('A new director for you, highly regarded', 0.35, 'novelty');

  if (prefs) {
    for (const x of t.genres) {
      if (prefs.boostGenres.includes(x)) add(`You asked for more ${x}`, 0.8, 'intent');
      if (prefs.muteGenres.includes(x)) add(`You asked for less ${x}`, -2.5, 'intent');
    }
    for (const c of [...t.directors, ...t.cast.slice(0, 5)]) {
      if (prefs.boostPeople.includes(c.personId)) add(`You follow ${c.name}`, 0.9, 'intent');
      if (prefs.mutePeople.includes(c.personId)) add(`You asked for less ${c.name}`, -2.5, 'intent');
    }
  }
  const fb = opts.feedback?.find((f) => f.titleId === t.id);
  if (fb?.kind === 'interested') add('You marked this as interesting', 1.0, 'feedback');
  if (fb?.kind === 'later') add('You saved this for later', 0.5, 'feedback');

  const score = reasons.reduce((s, r) => s + r.weight, 0);
  return { score: Math.round(score * 100) / 100, reasons: reasons.sort((x, y) => Math.abs(y.weight) - Math.abs(x.weight)) };
}

export function explain(reasons: Reason[]): string {
  const pos = reasons.filter((r) => r.weight > 0).slice(0, 3).map((r) => r.label);
  if (!pos.length) return 'A well-regarded title that is new to you.';
  return pos.join('. ') + '.';
}

export function recommend(entries: LibraryEntry[], catalog: Catalog, opts: RecommendOptions = {}): Recommendation[] {
  const entryMap = new Map(entries.map((e) => [e.titleId, e]));
  const profile = buildProfile(entries, catalog);
  const blocked = new Set((opts.feedback ?? []).filter((f) => f.kind === 'not_interested' || f.kind === 'seen').map((f) => f.titleId));
  const allowRewatch = opts.includeWatched ?? opts.settings?.prefs.allowRewatches ?? false;
  const kind = opts.kind ?? 'any';

  const scored: Recommendation[] = [];
  for (const t of catalog.titles) {
    if (kind !== 'any' && t.kind !== kind) continue;
    if (blocked.has(t.id) || opts.exclude?.has(t.id)) continue;
    const e = entryMap.get(t.id);
    if (!allowRewatch && isWatched(e)) continue;
    if (e?.lists.includes('abandoned')) continue;
    const { score, reasons } = scoreTitle(t, profile, e, catalog, entryMap, opts);
    scored.push({ title: t, score, reasons, explanation: explain(reasons) });
  }
  scored.sort((a, b) => b.score - a.score || a.title.title.localeCompare(b.title.title));

  // Greedy diversity: each pick penalises remaining candidates sharing its primary genre / director (MMR-style).
  const diversity = opts.diversity ?? 0.5;
  const limit = opts.limit ?? 12;
  const picked: Recommendation[] = [];
  const pool = scored.slice(0, 200);
  while (picked.length < limit && pool.length) {
    let bestIdx = 0, best = -Infinity;
    pool.forEach((c, i) => {
      const sameGenre = picked.filter((p) => p.title.genres[0] && p.title.genres[0] === c.title.genres[0]).length;
      const sameDir = picked.filter((p) => p.title.directors[0] && p.title.directors[0].personId === c.title.directors[0]?.personId).length;
      const sameCol = picked.filter((p) => p.title.collectionId && p.title.collectionId === c.title.collectionId).length;
      const adj = c.score - diversity * (0.35 * sameGenre + 0.6 * sameDir + 0.5 * sameCol);
      if (adj > best) { best = adj; bestIdx = i; }
    });
    picked.push(pool.splice(bestIdx, 1)[0]!);
  }
  return picked;
}

export function similarTo(titleId: string, catalog: Catalog, entries: LibraryEntry[], limit = 8): { title: Title; reasons: string[] }[] {
  const watched = new Set(entries.filter(isWatched).map((e) => e.titleId));
  return catalog.related(titleId, limit * 2).filter((r) => !watched.has(r.title.id)).slice(0, limit).map((r) => ({ title: r.title, reasons: r.reasons }));
}
