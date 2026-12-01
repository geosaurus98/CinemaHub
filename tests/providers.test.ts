import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createClient, ProviderError, RateLimiter, TtlCache } from '@/providers/http';
import { awardsQuery, mapAwards, mapOmdb, mapTvmaze, omdbClient, tvmazeClient } from '@/providers/secondary';
import { canonicalService, mapAvailability, mapMovie, MovieSchema, pickTrailer, ProvidersSchema, SearchSchema, tmdbClient } from '@/providers/tmdb';

const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });
const noSleep = async () => {};

describe('http client', () => {
  const Schema = z.object({ ok: z.boolean() });
  const mk = (fetchImpl: typeof fetch, extra = {}) => createClient({ provider: 't', baseUrl: 'https://x.test', fetchImpl, sleep: noSleep, perSecond: 1000, ...extra });

  it('validates response shape', async () => {
    const c = mk(vi.fn(async () => json({ nope: 1 })) as unknown as typeof fetch);
    await expect(c.get('/a', Schema)).rejects.toMatchObject({ code: 'invalid_response' });
  });
  it('caches successful responses and keeps secrets out of the cache key', async () => {
    const f = vi.fn(async () => json({ ok: true }));
    const cache = new TtlCache<unknown>();
    const c = mk(f as unknown as typeof fetch, { cache, query: () => ({ api_key: 'SECRET' }) });
    await c.get('/a', Schema, { q: 1 }); await c.get('/a', Schema, { q: 1 });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain('api_key=SECRET'); // sent upstream…
    expect(JSON.stringify([...(cache as unknown as { m: Map<string, unknown> }).m.keys()])).not.toContain('SECRET'); // …but never cached under
  });
  it('retries 429/5xx with Retry-After then succeeds', async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '1' } })).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(json({ ok: true }));
    const sleeps: number[] = [];
    const c = mk(f as unknown as typeof fetch, { sleep: async (ms: number) => { sleeps.push(ms); }, retries: 2 });
    await expect(c.get('/a', Schema)).resolves.toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(3);
    expect(sleeps[0]).toBe(1000);
  });
  it('gives up with a typed rate_limited error', async () => {
    const f = vi.fn(async () => new Response('', { status: 429 }));
    await expect(mk(f as unknown as typeof fetch, { retries: 1 }).get('/a', Schema)).rejects.toMatchObject({ code: 'rate_limited', httpStatus: 429 });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('404 is not retried and is typed', async () => {
    const f = vi.fn(async () => new Response('', { status: 404 }));
    await expect(mk(f as unknown as typeof fetch).get('/a', Schema)).rejects.toMatchObject({ code: 'not_found' });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('network failures become typed errors after retries', async () => {
    const f = vi.fn(async () => { throw new TypeError('fetch failed'); });
    await expect(mk(f as unknown as typeof fetch, { retries: 1 }).get('/a', Schema)).rejects.toMatchObject({ code: 'network' });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('times out hung requests', async () => {
    const f = vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
    await expect(mk(f as unknown as typeof fetch, { retries: 0, timeoutMs: 20 }).get('/a', Schema)).rejects.toMatchObject({ code: 'timeout' });
  });
  it('rate limiter spaces requests', async () => {
    let t = 0; const waits: number[] = [];
    const l = new RateLimiter(2, () => t, async (ms) => { waits.push(ms); t += ms; });
    await l.take(); await l.take(); await l.take();
    expect(waits.length).toBeGreaterThan(0);
    expect(waits[0]).toBeGreaterThanOrEqual(400);
  });
  it('cache expires and evicts', () => {
    let now = 0; const c = new TtlCache<number>(2, () => now);
    c.set('a', 1, 10); c.set('b', 2, 10); c.set('c', 3, 10);
    expect(c.get('a')).toBeUndefined(); expect(c.get('c')).toBe(3);
    now = 11; expect(c.get('c')).toBeUndefined();
  });
});

describe('TMDB adapter', () => {
  const movie = MovieSchema.parse({
    id: 603, title: 'The Matrix', original_title: 'The Matrix', release_date: '1999-03-30', overview: 'x', genres: [{ id: 28, name: 'Action' }], runtime: 136,
    budget: 63000000, revenue: 0, poster_path: '/p.jpg', backdrop_path: '/b.jpg', original_language: 'en', production_countries: [{ iso_3166_1: 'US' }],
    vote_average: 8.2, vote_count: 25000, belongs_to_collection: { id: 2344, name: 'The Matrix Collection' }, external_ids: { imdb_id: 'tt0133093' },
    credits: { cast: [{ id: 6384, name: 'Keanu Reeves', character: 'Neo', order: 0 }], crew: [{ id: 9340, name: 'Lana Wachowski', job: 'Director' }, { id: 1, name: 'Someone', job: 'Gaffer' }] },
    release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'R' }] }, { iso_3166_1: 'NZ', release_dates: [{ certification: '' }, { certification: 'R16' }] }] },
  });
  it('maps zero revenue to unknown, not zero', () => {
    const t = mapMovie(movie);
    expect(t.revenue).toBeUndefined();
    expect(t.budget).toBe(63_000_000);
  });
  it('maps runtime 0 and missing fields to undefined', () => {
    const t = mapMovie(MovieSchema.parse({ id: 1, title: 'X', runtime: 0, budget: 0, revenue: 0, vote_average: 0, vote_count: 0 }));
    expect(t).toMatchObject({ runtime: undefined, budget: undefined, revenue: undefined, ratings: [] });
  });
  it('prefers NZ classification and falls back to US; keeps provenance and canonical ids', () => {
    const t = mapMovie(movie, 'NZ');
    expect(t.certification).toEqual({ region: 'NZ', value: 'R16' });
    expect(mapMovie(movie, 'AU').certification).toEqual({ region: 'US', value: 'R' });
    expect(t.provenance).toMatchObject({ source: 'tmdb', ids: { tmdb: '603', imdb: 'tt0133093' } });
    expect(t.id).toBe('tmdb:movie:603');
    expect(t.directors.map((d) => d.name)).toEqual(['Lana Wachowski']);
    expect(t.ratings).toEqual([{ provider: 'tmdb', score: 8.2, scale: 10, votes: 25000 }]);
    expect(t.poster).toBe('https://image.tmdb.org/t/p/w500/p.jpg');
  });
  it('maps NZ availability by access type and canonical service names', () => {
    const raw = ProvidersSchema.parse({ results: { NZ: { link: 'https://www.themoviedb.org/movie/1/watch?locale=NZ', flatrate: [{ provider_name: 'Disney Plus' }, { provider_name: 'Neon' }], rent: [{ provider_name: 'Apple TV' }], free: [{ provider_name: 'ThreeNow' }] }, US: { flatrate: [{ provider_name: 'Hulu' }] } } });
    const a = mapAvailability('tmdb:movie:1', 'NZ', raw, new Date('2026-12-01T00:00:00Z'))!;
    expect(a.offers).toEqual([
      { service: 'Disney+', type: 'subscription', url: expect.any(String) }, { service: 'Neon', type: 'subscription', url: expect.any(String) },
      { service: 'ThreeNow', type: 'free', url: expect.any(String) }, { service: 'Apple TV', type: 'rent', url: expect.any(String) },
    ]);
    expect(a.source).toBe('tmdb/justwatch');
    expect(a.updatedAt).toBe('2026-12-01T00:00:00.000Z');
  });
  it('no region record → null (unknown), never an empty "not available"', () => {
    expect(mapAvailability('x', 'NZ', ProvidersSchema.parse({ results: { US: { flatrate: [{ provider_name: 'Hulu' }] } } }))).toBeNull();
  });
  it('service aliases', () => { expect(canonicalService('Amazon Prime Video')).toBe('Prime Video'); expect(canonicalService('Mubi')).toBe('Mubi'); });
  it('picks the official YouTube trailer', () => {
    expect(pickTrailer({ results: [{ key: 'a', site: 'YouTube', type: 'Trailer', official: false, name: 'fan' }, { key: 'b', site: 'YouTube', type: 'Trailer', official: true, name: 'official' }, { key: 'c', site: 'Vimeo', type: 'Trailer', official: true, name: 'v' }] })).toEqual({ key: 'b', name: 'official', official: true });
    expect(pickTrailer({ results: [] })).toBeNull();
  });
  it('is explicit when not configured', async () => {
    const prev = process.env.TMDB_API_READ_TOKEN; delete process.env.TMDB_API_READ_TOKEN;
    const c = tmdbClient({ region: 'NZ' });
    expect(c.configured).toBe(false);
    await expect(c.search('x')).rejects.toMatchObject({ code: 'not_configured', httpStatus: 501 });
    if (prev) process.env.TMDB_API_READ_TOKEN = prev;
  });
  it('end-to-end through the client with a mocked fetch', async () => {
    const f = vi.fn(async (u: URL | string) => String(u).includes('/search/') ? json({ results: [{ id: 1, media_type: 'movie', title: 'Hit' }] }) : json({}));
    const c = tmdbClient({ token: 't', region: 'NZ', fetchImpl: f as unknown as typeof fetch });
    const r = await c.search('hit');
    expect(SearchSchema.parse(r).results[0]!.title).toBe('Hit');
    const [url, init] = f.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.searchParams.get('query')).toBe('hit');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer t');
  });
});

describe('OMDb, TVmaze and Wikidata adapters', () => {
  it('OMDb keeps IMDb / RT / Metacritic separate and drops N/A', () => {
    const r = mapOmdb({ Response: 'True', imdbRating: '8.7', imdbVotes: '2,000,000', Awards: 'Won 3 Oscars.', Ratings: [{ Source: 'Rotten Tomatoes', Value: '88%' }, { Source: 'Metacritic', Value: 'N/A' }] });
    expect(r.ratings).toEqual([{ provider: 'imdb', score: 8.7, scale: 10, votes: 2_000_000 }, { provider: 'rottentomatoes', score: 88, scale: 100 }]);
    expect(r.awards).toBe('Won 3 Oscars.');
    expect(mapOmdb({ Response: 'True', imdbRating: 'N/A', Awards: 'N/A', Ratings: [] })).toEqual({ ratings: [], awards: undefined });
  });
  it('OMDb surfaces not-found and missing key', async () => {
    const c = omdbClient({ key: 'k', fetchImpl: (async () => json({ Response: 'False', Error: 'Incorrect IMDb ID.' })) as unknown as typeof fetch });
    await expect(c.byImdbId('tt0000001')).rejects.toMatchObject({ code: 'not_found' });
    const prev = process.env.OMDB_API_KEY; delete process.env.OMDB_API_KEY;
    await expect(omdbClient().byImdbId('tt1')).rejects.toMatchObject({ code: 'not_configured' });
    if (prev) process.env.OMDB_API_KEY = prev;
  });
  it('TVmaze maps episodes into seasons, skips unnumbered specials, strips HTML, keeps provider rating label', async () => {
    const show = { id: 82, name: 'Demo Show', type: 'Scripted', genres: ['Drama'], status: 'Running', premiered: '2011-04-17', rating: { average: 9.1 }, summary: '<p>Hello <b>world</b></p>', externals: { imdb: 'tt0944947' }, network: { name: 'HBO', country: { code: 'US' } },
      _embedded: { episodes: [{ id: 1, name: 'B', season: 1, number: 2, airdate: '2011-04-24', runtime: 60, rating: { average: 8.5 } }, { id: 2, name: 'A', season: 1, number: 1, airdate: '2011-04-17', runtime: 60, rating: { average: null } }, { id: 3, name: 'Special', season: 1, number: null }], cast: [{ person: { id: 9, name: 'P' }, character: { name: 'C' } }] } };
    const f = vi.fn(async () => json(show));
    const t = await tvmazeClient({ fetchImpl: f as unknown as typeof fetch }).show(82);
    expect(t.overview).toBe('Hello world');
    expect(t.seasons![0]!.episodes.map((e) => e.title)).toEqual(['A', 'B']);
    expect(t.seasons![0]!.episodes[0]!.rating).toBeUndefined();
    expect(t.seasons![0]!.episodes[1]).toMatchObject({ rating: 8.5, ratingProvider: 'tvmaze' });
    expect(t.ratings).toEqual([{ provider: 'tvmaze', score: 9.1, scale: 10 }]);
    expect(t.provenance.ids).toMatchObject({ tvmaze: '82', imdb: 'tt0944947' });
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain('embed[]=episodes');
  });
  it('TVmaze treats a null rating as no rating', () => expect(mapTvmaze({ id: 1, name: 'X', genres: [], rating: { average: null } }).ratings).toEqual([]));
  it('Wikidata: validates ids (no query injection) and dedupes awards', () => {
    expect(() => awardsQuery('tt0133093" . } DROP')).toThrow(ProviderError);
    expect(awardsQuery('tt0133093')).toContain('"tt0133093"');
    expect(mapAwards({ results: { bindings: [{ awardLabel: { value: 'Academy Award for Best Picture' } }, { awardLabel: { value: 'Academy Award for Best Picture' } }, { awardLabel: { value: 'BAFTA' } }] } })).toEqual(['Academy Award for Best Picture', 'BAFTA']);
  });
});
