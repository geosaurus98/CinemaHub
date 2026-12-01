import { describe, expect, it } from 'vitest';
import { allEpisodes, episodesUpTo, markEpisodes, progressId, ratingHeatmap, seasonEpisodes, seriesProgress } from '@/lib/episodes';
import { franchiseSummary } from '@/lib/franchise';
import { collaborators, degrees, filmographyProgress, shortestConnection } from '@/lib/graph';
import { buildProfile, recommend, signalFor } from '@/lib/recommend';
import { eloOrder, emptyElo, emptyTiers, moveToTier, nextPair, recordComparison, syncTiers, tierOrder, candidatesFor } from '@/lib/ranking';
import { seeded } from '@/lib/rng';
import type { EpisodeProgress, Feedback } from '@/lib/types';
import { catalog, T, TODAY, wantEntry, watchedEntry } from './helpers';

describe('recommendations', () => {
  const entries = [
    watchedEntry('the-dark-knight', { rating: 10 }), watchedEntry('inception', { rating: 9.5 }), watchedEntry('memento', { rating: 9 }),
    watchedEntry('the-notebook-missing', { rating: 3 }),
    watchedEntry('amelie', { rating: 4 }),
  ];
  const recs = recommend(entries, catalog, { limit: 10 });

  it('never recommends already-watched films by default', () => {
    const ids = new Set(recs.map((r) => r.title.id));
    for (const w of ['the-dark-knight', 'inception', 'memento', 'amelie']) expect(ids.has(T(w))).toBe(false);
  });
  it('allows rewatches when explicitly requested', () => {
    const ids = recommend(entries, catalog, { limit: 200, includeWatched: true }).map((r) => r.title.id);
    expect(ids).toContain(T('inception'));
  });
  it('favours a loved director and explains why', () => {
    const top = recs.slice(0, 4);
    expect(top.some((r) => r.title.directors.some((d) => d.name === 'Christopher Nolan'))).toBe(true);
    const nolan = recs.find((r) => r.title.directors.some((d) => d.name === 'Christopher Nolan'))!;
    expect(nolan.explanation).toMatch(/Christopher Nolan/);
    expect(nolan.reasons.every((r) => r.label && Number.isFinite(r.weight))).toBe(true);
  });
  it('is deterministic', () => expect(recommend(entries, catalog, { limit: 10 }).map((r) => r.title.id)).toEqual(recs.map((r) => r.title.id)));
  it('honours "not interested" and "already watched" feedback', () => {
    const fb: Feedback[] = [{ titleId: recs[0]!.title.id, kind: 'not_interested', at: 'x' }, { titleId: recs[1]!.title.id, kind: 'seen', at: 'x' }];
    const after = recommend(entries, catalog, { limit: 10, feedback: fb }).map((r) => r.title.id);
    expect(after).not.toContain(recs[0]!.title.id);
    expect(after).not.toContain(recs[1]!.title.id);
  });
  it('muted genres are pushed down; boosted people are pulled up', () => {
    const muted = recommend(entries, catalog, { limit: 300, settings: { prefs: { boostGenres: [], muteGenres: ['Science Fiction'], boostPeople: [], mutePeople: [], allowRewatches: false } } });
    const base = recommend(entries, catalog, { limit: 300 });
    const rank = (list: typeof base, id: string) => list.findIndex((r) => r.title.id === id);
    expect(rank(muted, T('interstellar'))).toBeGreaterThan(rank(base, T('interstellar')));
    const boosted = recommend(entries, catalog, { limit: 300, settings: { prefs: { boostGenres: [], muteGenres: [], boostPeople: ['p:hayao-miyazaki'], mutePeople: [], allowRewatches: false } } });
    expect(rank(boosted, T('spirited-away'))).toBeLessThan(rank(base, T('spirited-away')));
  });
  it('diversity avoids a list of one director/franchise', () => {
    const dirs = recs.map((r) => r.title.directors[0]?.name);
    expect(new Set(dirs).size).toBeGreaterThan(Math.floor(dirs.length / 2));
  });
  it('continues a franchise you are part-way through', () => {
    const r = recommend([watchedEntry('the-godfather', { rating: 9 })], catalog, { limit: 50 }).find((x) => x.title.id === T('the-godfather-part-ii'))!;
    expect(r.reasons.some((x) => x.kind === 'franchise' && x.weight > 0)).toBe(true);
  });
  it('profile is transparent and shrinks single observations', () => {
    const p = buildProfile([watchedEntry('the-godfather', { rating: 10 })], catalog);
    expect(p.sampleSize).toBe(1);
    expect(p.genres[0]!.score).toBeLessThan(1); // smoothing keeps one rating from dominating
    expect(signalFor(watchedEntry('alien', { rating: 3 }))).toBeLessThan(0);
    expect(signalFor(watchedEntry('alien', { rating: null }))).toBeGreaterThan(0);
  });
});

describe('episode progress', () => {
  const t = catalog.get('demo:tv-harbour-lights')!;
  const eps = allEpisodes(t);
  it('has an upcoming episode and no rating for it', () => {
    const up = eps.filter((e) => e.airDate! > TODAY);
    expect(up.length).toBeGreaterThan(0);
    expect(up.every((e) => e.rating === undefined)).toBe(true);
  });
  it('counts only aired episodes, finds next, and reports upcoming', () => {
    const aired = eps.filter((e) => e.airDate! <= TODAY);
    const prog = seriesProgress(t, [], TODAY);
    expect(prog.aired).toBe(aired.length);
    expect(prog.watched).toBe(0);
    expect(prog.next).toEqual(aired[0]);
    expect(prog.upcoming.length).toBe(eps.length - aired.length);
  });
  it('marking a season and then completing the aired set completes seasons but not "finished" while upcoming remain', () => {
    const marks = markEpisodes(t.id, seasonEpisodes(t, 1, TODAY), '2026-11-01', []);
    expect(marks).toHaveLength(8);
    const after = seriesProgress(t, marks, TODAY);
    expect(after.completedSeasons).toEqual([1]);
    expect(after.percent).toBe(Math.round((8 / after.aired) * 100));
    const all = markEpisodes(t.id, eps.filter((e) => e.airDate! <= TODAY), null, []);
    const done = seriesProgress(t, all, TODAY);
    expect(done.next).toBeUndefined();
    expect(done.finished).toBe(false);
    expect(done.completedSeasons).not.toContain(3); // season 3 still airing
  });
  it('marking is idempotent', () => {
    const first = markEpisodes(t.id, seasonEpisodes(t, 1, TODAY), '2026-11-01', []);
    expect(markEpisodes(t.id, seasonEpisodes(t, 1, TODAY), '2026-11-02', first)).toEqual([]);
  });
  it('catch-up marks every earlier aired episode', () => {
    expect(episodesUpTo(t, 2, 3, TODAY)).toHaveLength(8 + 3);
  });
  it('a finished miniseries is finished', () => {
    const ms = catalog.get('demo:tv-the-long-winter')!;
    const progress: EpisodeProgress[] = allEpisodes(ms).map((e) => ({ key: progressId(ms.id, e.season, e.number), titleId: ms.id, season: e.season, episode: e.number, watchedAt: null }));
    expect(seriesProgress(ms, progress, TODAY).finished).toBe(true);
  });
  it('heatmap tones are relative to the series range and flag best/worst', () => {
    const h = ratingHeatmap(t);
    const rated = h.cells.filter((c) => c.tone !== null);
    expect(Math.min(...rated.map((c) => c.tone!))).toBe(0);
    expect(Math.max(...rated.map((c) => c.tone!))).toBe(1);
    expect(h.best!.rating).toBe(h.max);
    expect(h.worst!.rating).toBe(h.min);
    expect(h.cells.filter((c) => c.tone === null).length).toBe(eps.filter((e) => e.airDate! > TODAY).length); // unrated future episodes stay blank
    expect(h.seasonAverages).toHaveLength(3);
  });
});

describe('rankings', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it('elo: winner gains, loser loses, symmetric and zero-sum for equal K', () => {
    const s = recordComparison(emptyElo(), 'a', 'b', 'a');
    expect(s.ratings.a).toBeGreaterThan(1500);
    expect(s.ratings.b).toBeLessThan(1500);
    expect(s.ratings.a! + s.ratings.b!).toBeCloseTo(3000, 5);
  });
  it('upsets move ratings more than expected wins', () => {
    let s = recordComparison(emptyElo(), 'a', 'b', 'a');
    const gain = (st: typeof s, w: string, l: string) => recordComparison(st, w, l, w).ratings[w]! - st.ratings[w]!;
    expect(gain(s, 'b', 'a')).toBeGreaterThan(gain(s, 'a', 'b'));
    s = recordComparison(s, 'a', 'c', 'skip');
    expect(s.ratings.c).toBeUndefined(); // skips change nothing
  });
  it('rejects invalid comparisons', () => {
    expect(() => recordComparison(emptyElo(), 'a', 'a', 'a')).toThrow();
    expect(() => recordComparison(emptyElo(), 'a', 'b', 'z')).toThrow();
  });
  it('never repeats a pair and finishes when exhausted', () => {
    let s = emptyElo();
    const seen = new Set<string>();
    const rng = seeded(1);
    for (let i = 0; i < 6; i++) {
      const p = nextPair(ids, s, rng)!;
      const k = [...p].sort().join('|');
      expect(seen.has(k)).toBe(false);
      seen.add(k);
      s = recordComparison(s, p[0], p[1], p[0]);
    }
    expect(nextPair(ids, s, rng)).toBeNull();
  });
  it('orders by rating', () => {
    let s = emptyElo();
    s = recordComparison(s, 'a', 'b', 'a'); s = recordComparison(s, 'a', 'c', 'a'); s = recordComparison(s, 'b', 'c', 'b');
    expect(eloOrder(['a', 'b', 'c'], s).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('tier lists: moves keep items unique and syncs with candidates', () => {
    let t = syncTiers(emptyTiers(), ids);
    expect(t.tiers.unranked).toEqual(ids);
    t = moveToTier(t, 'a', 'S'); t = moveToTier(t, 'b', 'S', 0); t = moveToTier(t, 'a', 'A');
    expect(t.tiers.S).toEqual(['b']); expect(t.tiers.A).toEqual(['a']);
    expect(tierOrder(t)).toEqual(['b', 'a']);
    expect(Object.values(t.tiers).flat().sort()).toEqual(ids);
    const synced = syncTiers(t, ['a', 'b', 'e']);
    expect(synced.tiers.unranked).toEqual(['e']);
    expect(Object.values(synced.tiers).flat().sort()).toEqual(['a', 'b', 'e']);
  });
  it('candidate scopes', () => {
    expect(candidatesFor('year:1999', catalog, []).every((i) => i.sublabel === '1999')).toBe(true);
    expect(candidatesFor('decade:1990', catalog, []).length).toBeGreaterThan(5);
    expect(candidatesFor('animated', catalog, []).map((i) => i.label)).toContain('Up');
    expect(candidatesFor('directors', catalog, []).map((i) => i.label)).toContain('Christopher Nolan');
    expect(candidatesFor('franchises', catalog, []).map((i) => i.label)).toContain('Star Wars');
    const w = candidatesFor('films', catalog, [watchedEntry('alien')], { watchedOnly: true });
    expect(w.map((i) => i.id)).toEqual([T('alien')]);
  });
});

describe('graph, challenges and franchises', () => {
  it('finds the shortest connection through shared films', () => {
    const p = shortestConnection(catalog, 'p:christian-bale', 'p:heath-ledger')!;
    expect(degrees(p)).toBe(1);
    expect(p[1]).toMatchObject({ type: 'title', title: 'The Dark Knight' });
    const far = shortestConnection(catalog, 'p:tim-allen', 'p:heath-ledger')!;
    expect(far).not.toBeNull();
    expect(degrees(far)).toBeGreaterThanOrEqual(2);
    expect(far[0]).toMatchObject({ type: 'person', name: 'Tim Allen' });
    expect(far.length % 2).toBe(1); // person, title, person …
  });
  it('same person is a 0-degree path; unknown person is null; disconnected is null', () => {
    expect(degrees(shortestConnection(catalog, 'p:tom-hanks', 'p:tom-hanks'))).toBe(0);
    expect(shortestConnection(catalog, 'p:nobody', 'p:tom-hanks')).toBeNull();
    expect(shortestConnection(catalog, 'p:alex-honnold', 'p:tom-hanks')).toBeNull();
  });
  it('lists frequent collaborators', () => {
    const c = collaborators(catalog, 'p:christian-bale');
    expect(c[0]!.films.length).toBeGreaterThanOrEqual(3);
  });
  it('tracks filmography completion', () => {
    const none = filmographyProgress(catalog, 'p:christopher-nolan', 'director', [])!;
    expect(none.watched).toBe(0);
    const some = filmographyProgress(catalog, 'p:christopher-nolan', 'director', [watchedEntry('inception'), watchedEntry('memento')])!;
    expect(some.watched).toBe(2);
    expect(some.total).toBe(none.total);
    expect(some.remaining.map((t) => t.title)).not.toContain('Inception');
    expect(some.percent).toBe(Math.round((2 / some.total) * 100));
  });
  it('franchise: release vs story order, runtime, watched/remaining, missing revenue', () => {
    const sw = franchiseSummary('star-wars', catalog, [watchedEntry('star-wars-a-new-hope')])!;
    expect(sw.releaseOrder[0]!.title).toMatch(/A New Hope/);
    expect(sw.storyOrder![0]!.title).toMatch(/Phantom Menace/);
    expect(sw.storyOrder!.map((t) => t.title).indexOf('Rogue One: A Star Wars Story')).toBeLessThan(sw.storyOrder!.map((t) => t.title).indexOf('Star Wars: Episode IV – A New Hope'));
    expect(sw.storyDiffersFromRelease).toBe(true);
    expect(sw.recommended.kind).toBe('release');
    expect(sw.recommended.explanation).toMatch(/first viewing/);
    expect(sw.watched).toHaveLength(1);
    expect(sw.remainingMinutes).toBe(sw.totalMinutes - 121);
    expect(sw.boxOffice.map((b) => b.title)).toEqual(['Star Wars: Episode IV – A New Hope']);
    expect(sw.boxOfficeMissing.length).toBe(sw.releaseOrder.length - 1); // unknown ≠ zero
  });
  it('franchise without documented story order has none', () => expect(franchiseSummary('godfather', catalog, [])!.storyOrder).toBeNull());
});

import { compareTitles } from '@/lib/compare';
describe('film comparison', () => {
  const rows = compareTitles([catalog.get('demo:inception')!, catalog.get('demo:interstellar')!], new Map([[T('inception'), watchedEntry('inception', { rating: 9 })]]));
  const row = (l: string) => rows.find((r) => r.label === l)!;
  it('marks a winner only for a same-provider, same-scale score, and none for a tie', () => {
    expect(row('Demo score (illustrative)').winner).toBeNull(); // 8.4 vs 8.4: tie
    const r = compareTitles([catalog.get('demo:inception')!, catalog.get('demo:memento')!], new Map()).find((x) => x.label.startsWith('Demo score'))!;
    expect(r.winner).toBe(0); // 8.4 vs 8.2
  });
  it('never picks a winner on box office and shows unknown instead of zero', () => {
    expect(row('Box office').winner).toBeUndefined();
    const m = compareTitles([catalog.get('demo:inception')!, catalog.get('demo:memento')!], new Map());
    expect(m.find((r) => r.label === 'Box office')!.values[1]).toBe('Not available');
    expect(m.find((r) => r.label === 'Budget')!.values[1]).toBe('Not available');
  });
  it('reports shared cast and personal data', () => {
    expect(row('Top cast').note).toMatch(/Michael Caine/);
    expect(row('Your rating').values).toEqual(['9/10', 'Not rated']);
  });
  it('refuses to compare a provider score that one film lacks', () => {
    const noScore = { ...catalog.get('demo:memento')!, ratings: [] };
    const r = compareTitles([catalog.get('demo:inception')!, noScore], new Map()).find((x) => x.label.startsWith('Demo score'))!;
    expect(r.winner).toBeNull(); expect(r.values[1]).toBe('Not available'); expect(r.note).toMatch(/no comparison/);
  });
});
