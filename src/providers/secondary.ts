import { z } from 'zod';
import type { Episode, ExternalRating, Season, Title } from '@/lib/types';
import { createClient, ProviderError } from './http';

// ───────────────────────── OMDb ─────────────────────────
/**
 * OMDb: external ratings keyed by IMDb id. Free tier is ~1,000 requests/day, personal use, key required; attribution to OMDb.
 * OMDb reports "N/A" for missing values; those become *absent*, not zero. IMDb/Rotten Tomatoes/Metacritic scores stay separate.
 */
const OmdbSchema = z.object({
  Response: z.string(), Error: z.string().optional(), Awards: z.string().optional(), imdbRating: z.string().optional(), imdbVotes: z.string().optional(),
  Metascore: z.string().optional(), Ratings: z.array(z.object({ Source: z.string(), Value: z.string() })).default([]),
});

export interface OmdbExtra { ratings: ExternalRating[]; awards?: string }

export function mapOmdb(raw: z.infer<typeof OmdbSchema>): OmdbExtra {
  const ratings: ExternalRating[] = [];
  const imdb = Number(raw.imdbRating);
  if (raw.imdbRating && raw.imdbRating !== 'N/A' && Number.isFinite(imdb)) {
    const votes = Number((raw.imdbVotes ?? '').replace(/,/g, ''));
    ratings.push({ provider: 'imdb', score: imdb, scale: 10, votes: Number.isFinite(votes) && votes > 0 ? votes : undefined });
  }
  for (const r of raw.Ratings) {
    if (r.Source === 'Rotten Tomatoes') { const v = parseInt(r.Value, 10); if (Number.isFinite(v)) ratings.push({ provider: 'rottentomatoes', score: v, scale: 100 }); }
    if (r.Source === 'Metacritic') { const v = parseInt(r.Value, 10); if (Number.isFinite(v)) ratings.push({ provider: 'metacritic', score: v, scale: 100 }); }
  }
  const awards = raw.Awards && raw.Awards !== 'N/A' ? raw.Awards : undefined;
  return { ratings, awards };
}

export function omdbClient(o: { key?: string; fetchImpl?: typeof fetch } = {}) {
  const key = o.key ?? process.env.OMDB_API_KEY;
  const http = key ? createClient({ provider: 'omdb', baseUrl: 'https://www.omdbapi.com', query: () => ({ apikey: key }), perSecond: 3, ttlMs: 24 * 3600_000, fetchImpl: o.fetchImpl }) : null;
  return {
    configured: !!http,
    async byImdbId(imdbId: string): Promise<OmdbExtra> {
      if (!http) throw new ProviderError('omdb', 'not_configured', 'OMDB_API_KEY is not set');
      const raw = await http.get('/', OmdbSchema, { i: imdbId });
      if (raw.Response === 'False') throw new ProviderError('omdb', 'not_found', raw.Error ?? 'Not found');
      return mapOmdb(raw);
    },
  };
}

// ───────────────────────── TVmaze ─────────────────────────
/**
 * TVmaze: keyless, CC BY-SA data (attribution + link required), ~20 calls / 10 s per IP. Excellent for episode lists, schedules and cast.
 * Ratings are TVmaze's own (rating.average) and remain labelled as such.
 */
const MazeShow = z.object({
  id: z.number(), name: z.string(), type: z.string().nullish(), language: z.string().nullish(), genres: z.array(z.string()).default([]), status: z.string().nullish(),
  runtime: z.number().nullish(), averageRuntime: z.number().nullish(), premiered: z.string().nullish(), officialSite: z.string().nullish(),
  rating: z.object({ average: z.number().nullable() }).nullish(), network: z.object({ name: z.string(), country: z.object({ code: z.string() }).nullish() }).nullish(),
  webChannel: z.object({ name: z.string() }).nullish(), image: z.object({ medium: z.string().nullish(), original: z.string().nullish() }).nullish(), summary: z.string().nullish(),
  externals: z.object({ imdb: z.string().nullish() }).nullish(),
  _embedded: z.object({
    episodes: z.array(z.object({ id: z.number(), name: z.string(), season: z.number(), number: z.number().nullable(), airdate: z.string().nullish(), runtime: z.number().nullish(), rating: z.object({ average: z.number().nullable() }).nullish(), summary: z.string().nullish() })).optional(),
    cast: z.array(z.object({ person: z.object({ id: z.number(), name: z.string() }), character: z.object({ name: z.string() }) })).optional(),
  }).optional(),
});
const MazeSearch = z.array(z.object({ score: z.number(), show: MazeShow }));
const stripHtml = (s?: string | null) => (s ? s.replace(/<[^>]+>/g, '').trim() : undefined);

export function mapTvmaze(s: z.infer<typeof MazeShow>, now = new Date()): Title {
  const eps = s._embedded?.episodes ?? [];
  const bySeason = new Map<number, Episode[]>();
  for (const e of eps) {
    if (e.number == null) continue; // specials without numbers are skipped rather than guessed
    const ep: Episode = {
      season: e.season, number: e.number, title: e.name, airDate: e.airdate || undefined, runtime: e.runtime ?? undefined,
      overview: stripHtml(e.summary), rating: e.rating?.average ?? undefined, ratingProvider: e.rating?.average != null ? 'tvmaze' : undefined,
    };
    bySeason.set(e.season, [...(bySeason.get(e.season) ?? []), ep]);
  }
  const seasons: Season[] = [...bySeason.entries()].sort((a, b) => a[0] - b[0]).map(([number, episodes]) => ({ number, episodes: episodes.sort((a, b) => a.number - b.number) }));
  const id = `tvmaze:${s.id}`;
  const type = (s.type ?? '').toLowerCase();
  return {
    id, kind: 'tv', title: s.name, year: s.premiered ? Number(s.premiered.slice(0, 4)) : undefined, releaseDate: s.premiered ?? undefined,
    overview: stripHtml(s.summary), genres: s.genres, runtime: s.averageRuntime ?? s.runtime ?? undefined,
    countries: s.network?.country ? [s.network.country.code] : [], languages: [], directors: [], writers: [],
    cast: (s._embedded?.cast ?? []).slice(0, 20).map((c) => ({ personId: `p:tvmaze-${c.person.id}`, name: c.person.name, character: c.character.name })),
    companies: [s.network?.name ?? s.webChannel?.name].filter((x): x is string => !!x),
    ratings: s.rating?.average != null ? [{ provider: 'tvmaze', score: s.rating.average, scale: 10 }] : [],
    poster: s.image?.original ?? s.image?.medium ?? undefined, hue: s.id % 360,
    tvFormat: type === 'documentary' ? 'documentary' : 'series', status: s.status ?? undefined, seasons,
    provenance: { source: 'tvmaze', fetchedAt: now.toISOString(), ids: { tvmaze: String(s.id), ...(s.externals?.imdb ? { imdb: s.externals.imdb } : {}) }, url: `https://www.tvmaze.com/shows/${s.id}` },
  };
}

export function tvmazeClient(o: { fetchImpl?: typeof fetch } = {}) {
  const http = createClient({ provider: 'tvmaze', baseUrl: 'https://api.tvmaze.com', perSecond: 1.5, ttlMs: 30 * 60_000, fetchImpl: o.fetchImpl });
  return {
    configured: true,
    async search(q: string) { return (await http.get('/search/shows', MazeSearch, { q })).map((r) => ({ score: r.score, title: mapTvmaze(r.show) })); },
    /** Full show with episodes and cast: uses the documented repeated `embed[]` parameters. */
    async show(id: number) {
      const raw = await http.get(`/shows/${id}?embed[]=episodes&embed[]=cast`, MazeShow);
      return mapTvmaze(raw);
    },
  };
}

// ───────────────────────── Wikidata ─────────────────────────
/**
 * Wikidata: CC0 structured data, used for *awards* (P166 "award received") and cross-identifiers, looked up by IMDb id (P345).
 * Requires a descriptive User-Agent. Coverage is uneven, so an empty result means "no data", not "no awards".
 */
const SparqlSchema = z.object({ results: z.object({ bindings: z.array(z.record(z.string(), z.object({ value: z.string() }))) }) });

export function awardsQuery(imdbId: string): string {
  if (!/^tt\d{5,10}$/.test(imdbId)) throw new ProviderError('wikidata', 'invalid_response', 'Invalid IMDb id');
  return `SELECT DISTINCT ?awardLabel ?forWorkLabel WHERE { ?film wdt:P345 "${imdbId}" . ?film p:P166 ?st . ?st ps:P166 ?award . OPTIONAL { ?st pq:P1686 ?forWork } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } LIMIT 60`;
}

export const mapAwards = (raw: z.infer<typeof SparqlSchema>): string[] => [...new Set(raw.results.bindings.map((b) => b['awardLabel']?.value).filter((x): x is string => !!x))].sort();

export function wikidataClient(o: { fetchImpl?: typeof fetch; contact?: string } = {}) {
  const ua = `CinemaHub/0.1 (personal film tracker${o.contact ? `; ${o.contact}` : ''})`;
  const http = createClient({ provider: 'wikidata', baseUrl: 'https://query.wikidata.org', headers: () => ({ 'user-agent': ua, accept: 'application/sparql-results+json' }), perSecond: 1, ttlMs: 24 * 3600_000, fetchImpl: o.fetchImpl, timeoutMs: 12000 });
  return {
    configured: true,
    async awardsFor(imdbId: string): Promise<string[]> { return mapAwards(await http.get('/sparql', SparqlSchema, { query: awardsQuery(imdbId), format: 'json' })); },
  };
}
