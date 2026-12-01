import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupSchema, CinemaDB, createBackup, kvGet, kvSet, restoreBackup } from '@/db/db';
import { isStale, loadAvailability, loadTitle } from '@/lib/client';
import { dailyQuestions, checkAnswer, emptyGameStats, liveStreak, makeQuestion, recordAnswer, recordDaily } from '@/lib/games';
import { addParticipant, castVote, decodeSession, encodeSession, encodeVotes, mergeVotes, mutuallyAccepted, newSession, randomAccepted, rankGroup, suggest } from '@/lib/group';
import { addView, exportCsv, removeView, setRating, toggleList, newEntry, isWatched } from '@/lib/library';
import { seeded } from '@/lib/rng';
import { buildSampleLibrary, SAMPLE_TAG } from '@/lib/sample';
import { applyPreset, defaultCriteria, PRESETS, randomPick, whatToWatch, type WywContext } from '@/lib/wyw';
import type { Availability, Title } from '@/lib/types';
import { catalog, T, TODAY, wantEntry, watchedEntry } from './helpers';

const ctx = (over: Partial<WywContext> = {}): WywContext => ({ catalog, entries: [], progress: [], feedback: [], settings: { prefs: { boostGenres: [], muteGenres: [], boostPeople: [], mutePeople: [], allowRewatches: false } }, availability: new Map(), today: TODAY, ...over });

describe('library operations', () => {
  it('mark watched removes want; rating validated and rounded to half points', () => {
    let e = toggleList(newEntry('x'), 'want', true);
    e = addView(e, { date: '2026-02-01' });
    expect(e.lists).toEqual(['watched']);
    expect(setRating(e, 7.3).rating).toBe(7.5);
    expect(() => setRating(e, 11)).toThrow(RangeError);
    expect(setRating(e, null).rating).toBeNull();
  });
  it('supports multiple viewings, and removing the last one unwatches', () => {
    let e = addView(newEntry('x'), { date: '2026-02-01' });
    e = addView(e, { date: '2026-03-01' });
    expect(e.views).toHaveLength(2);
    e = removeView(e, e.views[0]!.id); e = removeView(e, e.views[0]!.id);
    expect(isWatched(e)).toBe(false);
  });
  it('exports CSV with every personal field', () => {
    const csv = exportCsv([{ ...watchedEntry('alien', { rating: 8.5, dates: ['2026-01-01', '2026-02-02'] }), tags: ['horror night'], notes: 'tense, "wow"' }], catalog.byId);
    const [head, row] = csv.trim().split('\r\n');
    expect(head).toContain('watched_dates');
    expect(row).toContain('Alien,1979,movie,watched,8.5');
    expect(row).toContain('2026-01-01|2026-02-02');
    expect(row).toContain('"tense, ""wow"""');
  });
});

describe('What should I watch?', () => {
  it('under-90-minutes preset only returns short films', () => {
    const r = whatToWatch(applyPreset(defaultCriteria(), PRESETS.find((p) => p.id === 'short')!), ctx(), 10, seeded(1));
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.title.runtime! <= 90)).toBe(true);
    expect(r[0]!.reasons.some((x) => x.includes('90-minute'))).toBe(true);
  });
  it('excludes watched films and respects not-interested feedback', () => {
    const base = whatToWatch({ ...defaultCriteria(), maxMinutes: 90 }, ctx(), 50, seeded(1));
    const first = base[0]!.title.id;
    const after = whatToWatch({ ...defaultCriteria(), maxMinutes: 90 }, ctx({ entries: [watchedEntry(first.replace('demo:', ''))], feedback: [] }), 50, seeded(1));
    expect(after.map((x) => x.title.id)).not.toContain(first);
    const fb = whatToWatch({ ...defaultCriteria(), maxMinutes: 90 }, ctx({ feedback: [{ titleId: first, kind: 'not_interested', at: '' }] }), 50, seeded(1));
    expect(fb.map((x) => x.title.id)).not.toContain(first);
  });
  it('genre, rating, era and language constraints are hard', () => {
    const r = whatToWatch({ ...defaultCriteria(), genres: ['Horror'], minRating: 7.5, yearTo: 1989 }, ctx(), 50, seeded(2));
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) { expect(x.title.genres).toContain('Horror'); expect(x.title.year!).toBeLessThanOrEqual(1989); expect(x.title.ratings[0]!.score).toBeGreaterThanOrEqual(7.5); }
    const ko = whatToWatch({ ...defaultCriteria(), languages: ['ko'] }, ctx(), 50, seeded(2));
    expect(ko.map((x) => x.title.title).sort()).toEqual(['Memories of Murder', 'Oldboy', 'Parasite']);
  });
  it('group mode drops horror and very long films', () => {
    const r = whatToWatch({ ...defaultCriteria(), group: true }, ctx(), 500, seeded(3));
    expect(r.every((x) => !x.title.genres.includes('Horror') && (x.title.runtime ?? 0) <= 170)).toBe(true);
  });
  it('streaming: unknown availability is flagged, not claimed; known mismatches are excluded', () => {
    const avail = new Map<string, Availability>([[T('up'), { titleId: T('up'), region: 'NZ', source: 'tmdb/justwatch', updatedAt: 'x', offers: [{ service: 'Disney+', type: 'subscription' }] }], [T('wall-e'), { titleId: T('wall-e'), region: 'NZ', source: 'tmdb/justwatch', updatedAt: 'x', offers: [{ service: 'Netflix', type: 'subscription' }] }]]);
    const c = { ...defaultCriteria(), genres: ['Animation'], services: ['Disney+'] };
    const r = whatToWatch(c, ctx({ availability: avail }), 50, seeded(1));
    expect(r.find((x) => x.title.id === T('up'))!.availability).toBe('available');
    expect(r.find((x) => x.title.id === T('wall-e'))).toBeUndefined(); // known to be elsewhere
    expect(r.find((x) => x.title.id === T('spirited-away'))!.availability).toBe('unknown');
    expect(whatToWatch({ ...c, strictStreaming: true }, ctx({ availability: avail }), 50, seeded(1)).map((x) => x.title.id)).toEqual([T('up')]);
  });
  it('rental-only availability does not count as streaming on a subscription', () => {
    const avail = new Map<string, Availability>([[T('up'), { titleId: T('up'), region: 'NZ', source: 's', updatedAt: 'x', offers: [{ service: 'Apple TV', type: 'rent' }] }]]);
    const r = whatToWatch({ ...defaultCriteria(), genres: ['Animation'], services: ['Apple TV'] }, ctx({ availability: avail }), 50, seeded(1));
    expect(r.find((x) => x.title.id === T('up'))).toBeUndefined();
  });
  it('episode mode suggests the next episode of a series in progress', () => {
    const hl = catalog.get('demo:tv-harbour-lights')!;
    const first = hl.seasons![0]!.episodes[0]!;
    const r = whatToWatch({ ...defaultCriteria(), format: 'episode' }, ctx({ progress: [{ key: 'k', titleId: hl.id, season: 1, episode: 1, watchedAt: null }] }), 5, seeded(1));
    const x = r.find((y) => y.title.id === hl.id)!;
    expect(x.episode).toMatchObject({ season: 1, number: 2 });
    expect(x.episode!.number).not.toBe(first.number);
  });
  it('"series worth starting" never returns a series already begun', () => {
    const hl = catalog.get('demo:tv-harbour-lights')!;
    const r = whatToWatch({ ...defaultCriteria(), format: 'series', minRating: 7.5 }, ctx({ progress: [{ key: 'k', titleId: hl.id, season: 1, episode: 1, watchedAt: null }] }), 10, seeded(1));
    expect(r.map((x) => x.title.id)).not.toContain(hl.id);
    expect(r.length).toBeGreaterThan(0);
  });
  it('random picker respects constraints and is reproducible with a seed', () => {
    const c = { ...defaultCriteria(), maxMinutes: 100, genres: ['Comedy'] };
    const a = randomPick(c, ctx(), seeded(9))!, b = randomPick(c, ctx(), seeded(9))!;
    expect(a.title.id).toBe(b.title.id);
    for (let i = 0; i < 20; i++) { const p = randomPick(c, ctx(), seeded(i))!; expect(p.title.runtime!).toBeLessThanOrEqual(100); expect(p.title.genres).toContain('Comedy'); }
    expect(randomPick({ ...defaultCriteria(), maxMinutes: 10 }, ctx())).toBeUndefined();
  });
  it('every preset yields results on the demo catalogue', () => {
    for (const p of PRESETS) expect(whatToWatch(applyPreset(defaultCriteria(), p), ctx(), 5, seeded(4)).length, p.id).toBeGreaterThan(0);
  });
});

describe('group movie nights', () => {
  let s = newSession('Friday', 'sess1', new Date('2026-12-01T00:00:00Z'));
  s = addParticipant(addParticipant(addParticipant(s, 'a', 'Ana'), 'b', 'Ben'), 'c', 'Cam');
  for (const id of ['up', 'alien', 'toy-story', 'psycho']) s = suggest(s, T(id));
  s = suggest(s, T('up'));
  const vote = (p: string, t: string, v: 'like' | 'dislike' | 'veto') => { s = castVote(s, p, T(t), v); };
  vote('a', 'up', 'like'); vote('b', 'up', 'like'); vote('c', 'up', 'like');
  vote('a', 'toy-story', 'like'); vote('b', 'toy-story', 'like'); vote('c', 'toy-story', 'dislike');
  vote('a', 'alien', 'like'); vote('b', 'alien', 'veto');
  vote('a', 'psycho', 'like');
  it('deduplicates suggestions', () => expect(s.suggestions).toHaveLength(4));
  it('ranks by likes minus 2×dislikes; vetoes are ineligible and sink', () => {
    const rows = rankGroup(s, catalog);
    expect(rows.map((r) => r.titleId.replace('demo:', ''))).toEqual(['up', 'psycho', 'toy-story', 'alien']);
    expect(rows.find((r) => r.titleId === T('alien'))).toMatchObject({ eligible: false, vetoes: 1 });
    expect(rows.find((r) => r.titleId === T('psycho'))!.unvoted).toBe(2);
  });
  it('runtime and service constraints', () => {
    const short = rankGroup(s, catalog, { maxMinutes: 100 });
    expect(short.find((r) => r.titleId === T('up'))!.eligible).toBe(true);
    expect(short.find((r) => r.titleId === T('psycho'))!.eligible).toBe(false); // 109 min
    const av = new Map<string, Availability>([[T('up'), { titleId: T('up'), region: 'NZ', source: 's', updatedAt: 'x', offers: [{ service: 'Netflix', type: 'subscription' }] }]]);
    const svc = rankGroup(s, catalog, { services: ['Neon'], availability: av });
    expect(svc.find((r) => r.titleId === T('up'))!.eligible).toBe(false);
    expect(svc.find((r) => r.titleId === T('toy-story'))!.reasons).toContain('Availability unknown');
  });
  it('mutually accepted + random selection only from those', () => {
    const rows = rankGroup(s, catalog);
    expect(mutuallyAccepted(rows, s).map((r) => r.titleId.replace('demo:', '')).sort()).toEqual(['psycho', 'up']);
    expect(mutuallyAccepted(rows, s, 'unanimous').map((r) => r.titleId)).toEqual([T('up')]);
    for (let i = 0; i < 10; i++) expect(['demo:up', 'demo:psycho']).toContain(randomAccepted(rows, s, seeded(i))!.titleId);
  });
  it('shareable link carries suggestions but not votes or names', () => {
    const decoded = decodeSession(encodeSession(s))!;
    expect(decoded.suggestions).toEqual(s.suggestions);
    expect(decoded.votes).toEqual({}); expect(decoded.participants).toEqual([]);
    expect(decodeSession('garbage')).toBeNull();
  });
  it('multi-device: merges anonymous vote codes, rejects other sessions and junk', () => {
    const host = decodeSession(encodeSession(s))!;
    const merged = mergeVotes(host, encodeVotes('sess1', 'z', 'Zed', { [T('up')]: 'like', 'demo:not-suggested': 'like' }));
    expect(merged.session.participants.map((p) => p.name)).toEqual(['Zed']);
    expect(merged.session.votes.z).toEqual({ [T('up')]: 'like' });
    expect(mergeVotes(host, encodeVotes('other', 'z', 'Zed', {})).error).toMatch(/different session/);
    expect(mergeVotes(host, '%%%').error).toBeDefined();
  });
});

describe('games', () => {
  it('daily questions are identical for a date and differ across dates', () => {
    const a = dailyQuestions(catalog, '2026-12-01'), b = dailyQuestions(catalog, '2026-12-01'), c = dailyQuestions(catalog, '2026-12-02');
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(a.map((q) => q.id)).not.toEqual(c.map((q) => q.id));
  });
  it('every question type has exactly one correct option and a valid answer', () => {
    for (const type of ['cast', 'director', 'higherlower', 'connect', 'filmography'] as const) for (let i = 0; i < 25; i++) {
      const q = makeQuestion(type, catalog, 'medium', seeded(i), String(i));
      if (!q) continue;
      expect(q.options).toContain(q.answer);
      expect(new Set(q.options).size).toBe(q.options!.length);
      expect(checkAnswer(q, q.answer as string).correct).toBe(true);
      expect(checkAnswer(q, 'nope').correct).toBe(false);
    }
  });
  it('year questions give partial credit inside tolerance; order is exact; poster needs poster art', () => {
    const q = makeQuestion('year', catalog, 'medium', seeded(1))!;
    expect(checkAnswer(q, q.answer as number)).toEqual({ correct: true, score: 1 });
    const near = checkAnswer(q, (q.answer as number) + 2);
    expect(near.correct).toBe(false); expect(near.score).toBeGreaterThan(0); expect(near.score).toBeLessThan(1);
    expect(checkAnswer(q, (q.answer as number) + 50).score).toBe(0);
    const o = makeQuestion('order', catalog, 'medium', seeded(1))!;
    expect(checkAnswer(o, o.answer as string[]).correct).toBe(true);
    expect(checkAnswer(o, [...(o.answer as string[])].reverse()).correct).toBe(false);
    expect(makeQuestion('poster', catalog, 'easy', seeded(1))).toBeNull(); // demo has no licensed poster imagery
  });
  it('higher/lower compares ratings from one provider only and ties are never asked', () => {
    for (let i = 0; i < 30; i++) { const q = makeQuestion('higherlower', catalog, 'hard', seeded(i), String(i)); if (q) { const [a, b] = q.options!.map((o) => catalog.titles.find((t) => t.title === o)!); expect(a!.ratings[0]!.score).not.toBe(b!.ratings[0]!.score); } }
  });
  it('daily streaks extend on consecutive NZ days, reset after a gap, and ignore re-submission', () => {
    let s = emptyGameStats();
    s = recordDaily(s, '2026-11-29', 4, 5); s = recordDaily(s, '2026-11-30', 5, 5); s = recordDaily(s, '2026-11-30', 1, 5);
    expect(s.streak).toMatchObject({ current: 2, best: 2 });
    expect(s.dailyResults['2026-11-30']!.score).toBe(5); // first result stands
    expect(liveStreak(s, '2026-12-01')).toBe(2);
    expect(liveStreak(s, '2026-12-03')).toBe(0);
    s = recordDaily(s, '2026-12-05', 3, 5);
    expect(s.streak).toMatchObject({ current: 1, best: 2 });
    expect(s.personalBests.dailyScore).toBe(5);
  });
  it('records per-game stats and personal bests', () => {
    let s = recordAnswer(emptyGameStats(), 'cast', 'hard', { correct: true, score: 1 }, 3);
    s = recordAnswer(s, 'cast', 'hard', { correct: false, score: 0 }, 0);
    expect(s).toMatchObject({ played: 2, correct: 1, points: 30 });
    expect(s.byGame.cast).toEqual({ played: 2, correct: 1, best: 3 });
    expect(s.personalBests.runStreak).toBe(3);
  });
});

describe('sample data', () => {
  it('is deterministic, tagged and removable', () => {
    const a = buildSampleLibrary(catalog, TODAY), b = buildSampleLibrary(catalog, TODAY);
    expect(a.entries.map((e) => e.titleId)).toEqual(b.entries.map((e) => e.titleId));
    expect(a.entries.every((e) => e.tags.includes(SAMPLE_TAG))).toBe(true);
    expect(a.entries.filter((e) => e.lists.includes('watched')).length).toBeGreaterThan(40);
    expect(a.progress.length).toBeGreaterThan(5);
  });
});

describe('offline behaviour', () => {
  let db: CinemaDB;
  beforeEach(() => { db = new CinemaDB(`t-${Math.random()}`); });
  const title: Title = { ...catalog.get('demo:inception')!, id: 'tmdb:movie:27205', provenance: { source: 'tmdb', ids: { tmdb: '27205' } } };
  const okFetch = vi.fn(async () => new Response(JSON.stringify({ data: title, warnings: ['w'] }), { status: 200 }));
  const failFetch = vi.fn(async () => { throw new TypeError('offline'); });

  it('caches network results, then serves them flagged stale when offline', async () => {
    const live = await loadTitle(db, title.id, okFetch as unknown as typeof fetch);
    expect(live).toMatchObject({ source: 'network', warnings: ['w'] });
    const off = await loadTitle(db, title.id, failFetch as unknown as typeof fetch);
    expect(off).toMatchObject({ source: 'cache', stale: true });
    expect(off.data!.title).toBe('Inception');
  });
  it('reports a clear error when offline with nothing cached', async () => {
    const r = await loadTitle(db, title.id, failFetch as unknown as typeof fetch);
    expect(r).toMatchObject({ data: null, source: 'none' });
    expect(r.error).toMatch(/offline/);
  });
  it('provider errors fall back to cache, and bad payloads are rejected rather than stored', async () => {
    await db.titles.put(title);
    const down = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'TMDB down' } }), { status: 502 }));
    expect(await loadTitle(db, title.id, down as unknown as typeof fetch)).toMatchObject({ source: 'cache', stale: true, error: 'TMDB down' });
    const junk = vi.fn(async () => new Response(JSON.stringify({ data: { nope: 1 } }), { status: 200 }));
    expect((await loadTitle(db, title.id, junk as unknown as typeof fetch)).source).toBe('cache');
  });
  it('local titles (demo/import) never hit the network', async () => {
    const f = vi.fn();
    expect((await loadTitle(db, 'demo:alien', f as unknown as typeof fetch)).source).toBe('none');
    expect(f).not.toHaveBeenCalled();
  });
  it('availability: unknown stays unknown, stale cache is kept and flagged', async () => {
    const none = vi.fn(async () => new Response(JSON.stringify({ data: null }), { status: 200 }));
    expect((await loadAvailability(db, 'tmdb:movie:1', none as unknown as typeof fetch)).data).toBeNull();
    const a: Availability = { titleId: 'tmdb:movie:2', region: 'NZ', source: 'tmdb/justwatch', updatedAt: '2026-11-01T00:00:00Z', offers: [{ service: 'Neon', type: 'subscription' }] };
    await db.availability.put(a);
    const r = await loadAvailability(db, 'tmdb:movie:2', failFetch as unknown as typeof fetch);
    expect(r).toMatchObject({ source: 'cache', stale: true });
    expect(isStale(a, new Date('2026-12-01T00:00:00Z').getTime())).toBe(true);
    expect(isStale({ updatedAt: '2026-11-30T00:00:00Z' }, new Date('2026-12-01T00:00:00Z').getTime())).toBe(false);
  });
});

describe('backup and restore', () => {
  let db: CinemaDB;
  beforeEach(async () => {
    db = new CinemaDB(`b-${Math.random()}`);
    await db.library.bulkPut([watchedEntry('alien', { rating: 9 }), wantEntry('up', 2)]);
    await db.episodes.put({ key: 'demo:tv-x#s1e1', titleId: 'demo:tv-x', season: 1, episode: 1, watchedAt: '2026-01-01' });
    await db.feedback.put({ titleId: T('psycho'), kind: 'later', at: 'x' });
    await db.titles.put({ ...catalog.get('demo:alien')!, id: 'import:x-2000', provenance: { source: 'import', ids: {} } });
    await kvSet(db, 'settings', { theme: 'dark' });
  });
  it('round-trips everything through JSON', async () => {
    const backup = JSON.parse(JSON.stringify(await createBackup(db, new Date('2026-12-01T00:00:00Z'))));
    expect(BackupSchema.safeParse(backup).success).toBe(true);
    const fresh = new CinemaDB(`r-${Math.random()}`);
    const res = await restoreBackup(fresh, backup);
    expect(res).toEqual({ ok: true, counts: { library: 2, episodes: 1, feedback: 1, titles: 1 } });
    expect((await fresh.library.get(T('alien')))!.rating).toBe(9);
    expect(await kvGet(fresh, 'settings', null)).toEqual({ theme: 'dark' });
  });
  it('replace wipes existing data; merge keeps it', async () => {
    const backup = JSON.parse(JSON.stringify(await createBackup(db)));
    await db.library.put(wantEntry('jaws'));
    await restoreBackup(db, backup, 'merge');
    expect(await db.library.count()).toBe(3);
    await restoreBackup(db, backup, 'replace');
    expect(await db.library.count()).toBe(2);
  });
  it('an invalid or tampered file is rejected and leaves existing data untouched', async () => {
    const before = await db.library.count();
    for (const bad of [{ app: 'other' }, { app: 'cinemahub', version: 99, exportedAt: 'x', library: [], episodes: [], feedback: [], titles: [], kv: [] }, null, 'text',
      { app: 'cinemahub', version: 1, exportedAt: 'x', library: [{ titleId: 5 }], episodes: [], feedback: [], titles: [], kv: [] }]) {
      const r = await restoreBackup(db, bad);
      expect(r.ok).toBe(false);
    }
    expect(await db.library.count()).toBe(before);
    expect((await db.library.get(T('alien')))!.rating).toBe(9);
  });
});
