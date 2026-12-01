import { z } from 'zod';
import type { AccessType, Availability, Credit, Episode, Season, Title } from '@/lib/types';
import { createClient, ProviderError, type JsonClient } from './http';

/**
 * TMDB adapter (primary metadata + watch providers).
 * Terms: free for personal/non-commercial use with attribution ("This product uses the TMDB API but is not endorsed or certified by TMDB.");
 * commercial use needs a licence. Images are served from image.tmdb.org. Watch-provider data is supplied by JustWatch and requires
 * JustWatch attribution. TMDB uses 0 for unknown budget/revenue/runtime, which this adapter maps to *undefined*, never zero.
 */

export const IMG = 'https://image.tmdb.org/t/p';
export const tmdbImage = (path: string | null | undefined, size: 'w342' | 'w500' | 'w780' | 'w1280' = 'w500') => (path ? `${IMG}/${size}${path}` : undefined);

const nz = <T extends z.ZodTypeAny>(s: T) => s.nullish();
const Genre = z.object({ id: z.number(), name: z.string() });
const CastSchema = z.object({ id: z.number(), name: z.string(), character: nz(z.string()), order: nz(z.number()) });
const CrewSchema = z.object({ id: z.number(), name: z.string(), job: z.string(), department: nz(z.string()) });

export const MovieSchema = z.object({
  id: z.number(), title: z.string(), original_title: nz(z.string()), release_date: nz(z.string()), overview: nz(z.string()), tagline: nz(z.string()),
  genres: z.array(Genre).default([]), runtime: nz(z.number()), budget: nz(z.number()), revenue: nz(z.number()),
  poster_path: nz(z.string()), backdrop_path: nz(z.string()), original_language: nz(z.string()),
  production_companies: z.array(z.object({ name: z.string() })).default([]),
  production_countries: z.array(z.object({ iso_3166_1: z.string() })).default([]),
  vote_average: nz(z.number()), vote_count: nz(z.number()),
  belongs_to_collection: nz(z.object({ id: z.number(), name: z.string() })),
  imdb_id: nz(z.string()),
  external_ids: nz(z.object({ imdb_id: nz(z.string()) })),
  credits: nz(z.object({ cast: z.array(CastSchema).default([]), crew: z.array(CrewSchema).default([]) })),
  release_dates: nz(z.object({ results: z.array(z.object({ iso_3166_1: z.string(), release_dates: z.array(z.object({ certification: z.string() })) })) })),
});
export type TmdbMovie = z.infer<typeof MovieSchema>;

export const TvSchema = z.object({
  id: z.number(), name: z.string(), original_name: nz(z.string()), first_air_date: nz(z.string()), overview: nz(z.string()),
  genres: z.array(Genre).default([]), episode_run_time: z.array(z.number()).default([]), poster_path: nz(z.string()), backdrop_path: nz(z.string()),
  original_language: nz(z.string()), origin_country: z.array(z.string()).default([]), status: nz(z.string()), type: nz(z.string()),
  vote_average: nz(z.number()), vote_count: nz(z.number()),
  production_companies: z.array(z.object({ name: z.string() })).default([]),
  seasons: z.array(z.object({ season_number: z.number(), name: nz(z.string()) })).default([]),
  external_ids: nz(z.object({ imdb_id: nz(z.string()) })),
  aggregate_credits: nz(z.object({ cast: z.array(z.object({ id: z.number(), name: z.string(), roles: z.array(z.object({ character: nz(z.string()) })).default([]) })).default([]) })),
  created_by: z.array(z.object({ id: z.number(), name: z.string() })).default([]),
});
export type TmdbTv = z.infer<typeof TvSchema>;

export const SeasonDetailSchema = z.object({
  season_number: z.number(), name: nz(z.string()),
  episodes: z.array(z.object({ episode_number: z.number(), season_number: z.number(), name: z.string(), overview: nz(z.string()), air_date: nz(z.string()), runtime: nz(z.number()), vote_average: nz(z.number()), vote_count: nz(z.number()) })).default([]),
});

export const SearchSchema = z.object({
  results: z.array(z.object({
    id: z.number(), media_type: nz(z.string()), title: nz(z.string()), name: nz(z.string()), release_date: nz(z.string()), first_air_date: nz(z.string()),
    poster_path: nz(z.string()), overview: nz(z.string()), vote_average: nz(z.number()), genre_ids: z.array(z.number()).default([]), original_language: nz(z.string()),
  })).default([]),
});
export type TmdbSearch = z.infer<typeof SearchSchema>;

export const ProvidersSchema = z.object({
  results: z.record(z.string(), z.object({
    link: nz(z.string()),
    flatrate: z.array(z.object({ provider_name: z.string() })).optional(), free: z.array(z.object({ provider_name: z.string() })).optional(),
    ads: z.array(z.object({ provider_name: z.string() })).optional(), rent: z.array(z.object({ provider_name: z.string() })).optional(),
    buy: z.array(z.object({ provider_name: z.string() })).optional(),
  })).default({}),
});

export const PersonSchema = z.object({
  id: z.number(), name: z.string(), biography: nz(z.string()), birthday: nz(z.string()), deathday: nz(z.string()), place_of_birth: nz(z.string()),
  profile_path: nz(z.string()), known_for_department: nz(z.string()),
});
export interface PersonProfile { id: string; name: string; bio?: string; born?: string; died?: string; birthplace?: string; image?: string; department?: string }
export const mapPerson = (p: z.infer<typeof PersonSchema>): PersonProfile => ({
  id: `p:tmdb-${p.id}`, name: p.name, bio: p.biography?.trim() || undefined, born: p.birthday || undefined, died: p.deathday || undefined,
  birthplace: p.place_of_birth || undefined, image: tmdbImage(p.profile_path, 'w342'), department: p.known_for_department || undefined,
});

export const VideosSchema = z.object({ results: z.array(z.object({ key: z.string(), site: z.string(), type: z.string(), official: nz(z.boolean()), name: z.string() })).default([]) });

const yearFrom = (d?: string | null) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : undefined);
/** TMDB reports 0 for "unknown"; treat zero as missing, never as a real figure. */
const positive = (n?: number | null) => (typeof n === 'number' && n > 0 ? n : undefined);
const tmdbPerson = (id: number): string => `p:tmdb-${id}`;
const credit = (id: number, name: string, character?: string | null): Credit => ({ personId: tmdbPerson(id), name, character: character ?? undefined });
const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

export function mapMovie(m: TmdbMovie, region = 'NZ', now = new Date()): Title {
  const crew = m.credits?.crew ?? [];
  const certs = m.release_dates?.results ?? [];
  const pick = certs.find((r) => r.iso_3166_1 === region) ?? certs.find((r) => r.iso_3166_1 === 'US');
  const cert = pick?.release_dates.map((r) => r.certification).find((c) => c);
  const imdb = m.external_ids?.imdb_id ?? m.imdb_id ?? undefined;
  const id = `tmdb:movie:${m.id}`;
  return {
    id, kind: 'movie', title: m.title, originalTitle: m.original_title && m.original_title !== m.title ? m.original_title : undefined,
    year: yearFrom(m.release_date), releaseDate: m.release_date || undefined, overview: m.overview || undefined, tagline: m.tagline || undefined,
    genres: m.genres.map((g) => g.name), runtime: positive(m.runtime),
    certification: cert && pick ? { region: pick.iso_3166_1, value: cert } : undefined,
    countries: m.production_countries.map((c) => c.iso_3166_1), languages: m.original_language ? [m.original_language] : [],
    directors: crew.filter((c) => c.job === 'Director').map((c) => credit(c.id, c.name)),
    writers: crew.filter((c) => ['Writer', 'Screenplay', 'Story'].includes(c.job)).map((c) => credit(c.id, c.name)),
    cast: (m.credits?.cast ?? []).slice(0, 20).map((c) => credit(c.id, c.name, c.character)),
    companies: m.production_companies.map((c) => c.name),
    budget: positive(m.budget), revenue: positive(m.revenue),
    ratings: m.vote_average && m.vote_count ? [{ provider: 'tmdb', score: m.vote_average, scale: 10, votes: m.vote_count }] : [],
    collectionId: m.belongs_to_collection ? `tmdb:collection:${m.belongs_to_collection.id}` : undefined,
    poster: tmdbImage(m.poster_path, 'w500'), backdrop: tmdbImage(m.backdrop_path, 'w1280'), hue: hueOf(id),
    provenance: { source: 'tmdb', fetchedAt: now.toISOString(), ids: { tmdb: String(m.id), ...(imdb ? { imdb } : {}), ...(m.belongs_to_collection ? { collectionName: m.belongs_to_collection.name } : {}) }, url: `https://www.themoviedb.org/movie/${m.id}` },
  };
}

export function mapTv(t: TmdbTv, seasons: Season[] = [], now = new Date()): Title {
  const id = `tmdb:tv:${t.id}`;
  const fmt = t.type === 'Miniseries' ? 'miniseries' : t.type === 'Documentary' ? 'documentary' : 'series';
  return {
    id, kind: 'tv', title: t.name, originalTitle: t.original_name && t.original_name !== t.name ? t.original_name : undefined,
    year: yearFrom(t.first_air_date), releaseDate: t.first_air_date || undefined, overview: t.overview || undefined,
    genres: t.genres.map((g) => g.name), runtime: positive(t.episode_run_time[0]), countries: t.origin_country, languages: t.original_language ? [t.original_language] : [],
    directors: t.created_by.map((c) => credit(c.id, c.name)), writers: [],
    cast: (t.aggregate_credits?.cast ?? []).slice(0, 20).map((c) => credit(c.id, c.name, c.roles[0]?.character)),
    companies: t.production_companies.map((c) => c.name),
    ratings: t.vote_average && t.vote_count ? [{ provider: 'tmdb', score: t.vote_average, scale: 10, votes: t.vote_count }] : [],
    poster: tmdbImage(t.poster_path), backdrop: tmdbImage(t.backdrop_path, 'w1280'), hue: hueOf(id), tvFormat: fmt, status: t.status ?? undefined, seasons,
    provenance: { source: 'tmdb', fetchedAt: now.toISOString(), ids: { tmdb: String(t.id), ...(t.external_ids?.imdb_id ? { imdb: t.external_ids.imdb_id } : {}) }, url: `https://www.themoviedb.org/tv/${t.id}` },
  };
}

export function mapSeason(s: z.infer<typeof SeasonDetailSchema>): Season {
  return {
    number: s.season_number, name: s.name ?? undefined,
    episodes: s.episodes.map((e): Episode => ({
      season: e.season_number, number: e.episode_number, title: e.name, overview: e.overview || undefined, airDate: e.air_date || undefined,
      runtime: positive(e.runtime), rating: e.vote_count && e.vote_average ? e.vote_average : undefined, ratingProvider: e.vote_count && e.vote_average ? 'tmdb' : undefined,
    })),
  };
}

/** Provider names as TMDB spells them → the service names CinemaHub uses. Unlisted providers map to "Other" (kept verbatim in `service`). */
export const SERVICE_ALIASES: Record<string, string> = {
  netflix: 'Netflix', 'disney plus': 'Disney+', 'disney+': 'Disney+', 'amazon prime video': 'Prime Video', 'prime video': 'Prime Video', 'amazon video': 'Prime Video',
  neon: 'Neon', 'tvnz+': 'TVNZ+', tvnz: 'TVNZ+', 'tvnz on demand': 'TVNZ+', threenow: 'ThreeNow', 'apple tv': 'Apple TV', 'apple tv plus': 'Apple TV', 'apple tv+': 'Apple TV',
  stan: 'Stan', youtube: 'YouTube', 'google play movies': 'Google Play',
};
export const canonicalService = (name: string) => SERVICE_ALIASES[name.trim().toLowerCase()] ?? name;

export function mapAvailability(titleId: string, region: string, raw: z.infer<typeof ProvidersSchema>, now = new Date()): Availability | null {
  const r = raw.results[region];
  if (!r) return null; // no data for this region ≠ "not available": the caller shows "unknown"
  const offers: Availability['offers'] = [];
  const add = (list: { provider_name: string }[] | undefined, type: AccessType) => list?.forEach((p) => offers.push({ service: canonicalService(p.provider_name), type, url: r.link ?? undefined }));
  add(r.flatrate, 'subscription'); add(r.free, 'free'); add(r.ads, 'ads'); add(r.rent, 'rent'); add(r.buy, 'buy');
  return { titleId, region, offers, source: 'tmdb/justwatch', sourceUrl: r.link ?? undefined, updatedAt: now.toISOString() };
}

export function pickTrailer(v: z.infer<typeof VideosSchema>): { key: string; name: string; official: boolean } | null {
  const yt = v.results.filter((x) => x.site === 'YouTube' && x.type === 'Trailer');
  const best = yt.find((x) => x.official) ?? yt[0];
  return best ? { key: best.key, name: best.name, official: !!best.official } : null;
}

export interface TmdbConfig { token?: string; region: string; fetchImpl?: typeof fetch }

export function tmdbClient(cfg: TmdbConfig) {
  const token = cfg.token ?? process.env.TMDB_API_READ_TOKEN;
  const http: JsonClient | null = token
    ? createClient({ provider: 'tmdb', baseUrl: 'https://api.themoviedb.org/3', headers: () => ({ authorization: `Bearer ${token}` }), perSecond: 20, ttlMs: 30 * 60_000, fetchImpl: cfg.fetchImpl })
    : null;
  const need = () => { if (!http) throw new ProviderError('tmdb', 'not_configured', 'TMDB_API_READ_TOKEN is not set'); return http; };
  return {
    configured: !!http,
    async search(query: string, kind: 'movie' | 'tv' | 'multi' = 'multi') { return need().get(`/search/${kind}`, SearchSchema, { query, include_adult: 'false', language: 'en-NZ' }); },
    async movie(id: number) { const m = await need().get(`/movie/${id}`, MovieSchema, { append_to_response: 'credits,release_dates,external_ids', language: 'en-NZ' }); return mapMovie(m, cfg.region); },
    async tv(id: number) {
      const h = need();
      const t = await h.get(`/tv/${id}`, TvSchema, { append_to_response: 'aggregate_credits,external_ids', language: 'en-NZ' });
      const nums = t.seasons.map((s) => s.season_number).filter((n) => n > 0);
      const seasons = await Promise.all(nums.map(async (n) => mapSeason(await h.get(`/tv/${id}/season/${n}`, SeasonDetailSchema, { language: 'en-NZ' }))));
      return mapTv(t, seasons);
    },
    async trending(kind: 'movie' | 'tv' = 'movie', window: 'day' | 'week' = 'week') { return need().get(`/trending/${kind}/${window}`, SearchSchema); },
    async upcoming() { return need().get('/movie/upcoming', SearchSchema, { region: cfg.region }); },
    async availability(kind: 'movie' | 'tv', id: number) {
      const raw = await need().get(`/${kind}/${id}/watch/providers`, ProvidersSchema, {}, { ttlMs: 6 * 3600_000 });
      return mapAvailability(`tmdb:${kind}:${id}`, cfg.region, raw);
    },
    async person(id: number) { return mapPerson(await need().get(`/person/${id}`, PersonSchema, { language: 'en-NZ' })); },
    async trailer(kind: 'movie' | 'tv', id: number) { return pickTrailer(await need().get(`/${kind}/${id}/videos`, VideosSchema)); },
  };
}
