import { NextResponse } from 'next/server';
import { ProviderError } from '@/providers/http';
import { omdbClient, tvmazeClient, wikidataClient } from '@/providers/secondary';
import { tmdbClient } from '@/providers/tmdb';

export const region = () => (process.env.CINEMAHUB_REGION ?? 'NZ').toUpperCase();

let cached: { tmdb: ReturnType<typeof tmdbClient>; omdb: ReturnType<typeof omdbClient>; tvmaze: ReturnType<typeof tvmazeClient>; wikidata: ReturnType<typeof wikidataClient> } | null = null;

/** Clients are created once per server process so their caches and rate limiters are shared across requests. */
export function providers() {
  cached ??= { tmdb: tmdbClient({ region: region() }), omdb: omdbClient(), tvmaze: tvmazeClient(), wikidata: wikidataClient() };
  return cached;
}

export interface Capability { id: string; label: string; configured: boolean; keyRequired: boolean; provides: string[]; attribution: string; terms: string }

export function capabilities(): Capability[] {
  const p = providers();
  return [
    { id: 'tmdb', label: 'The Movie Database (TMDB)', configured: p.tmdb.configured, keyRequired: true, provides: ['search', 'film & TV metadata', 'credits', 'images', 'trailers (YouTube keys)', 'trending & upcoming', 'NZ watch providers (JustWatch data)'], attribution: 'This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming data provided by JustWatch.', terms: 'Free for personal/non-commercial use; commercial use needs a licence.' },
    { id: 'omdb', label: 'OMDb', configured: p.omdb.configured, keyRequired: true, provides: ['IMDb rating & votes', 'Rotten Tomatoes', 'Metacritic', 'awards summary'], attribution: 'Ratings via OMDb (omdbapi.com).', terms: 'Free tier ≈1,000 requests/day for personal use.' },
    { id: 'tvmaze', label: 'TVmaze', configured: true, keyRequired: false, provides: ['TV search', 'episodes & air dates', 'cast', 'episode ratings'], attribution: 'TV data from TVmaze.com (CC BY-SA 4.0).', terms: 'Keyless; about 20 calls per 10 s per IP; attribution required.' },
    { id: 'wikidata', label: 'Wikidata', configured: true, keyRequired: false, provides: ['awards (P166)', 'cross-identifiers'], attribution: 'Data from Wikidata (CC0).', terms: 'Keyless; descriptive User-Agent required; coverage is uneven.' },
  ];
}

export function fail(e: unknown) {
  if (e instanceof ProviderError) {
    return NextResponse.json({ error: { provider: e.provider, code: e.code, message: e.message } }, { status: e.httpStatus, headers: e.retryAfterMs ? { 'retry-after': String(Math.ceil(e.retryAfterMs / 1000)) } : undefined });
  }
  return NextResponse.json({ error: { code: 'internal', message: 'Unexpected server error' } }, { status: 500 });
}

// Per-IP limiter for our own API (in-memory; per server instance).
const hits = new Map<string, { n: number; reset: number }>();
export function limited(req: Request, max = 60, windowMs = 60_000): NextResponse | null {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) { hits.set(ip, { n: 1, reset: now + windowMs }); return null; }
  h.n++;
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  return h.n > max ? NextResponse.json({ error: { code: 'rate_limited', message: 'Too many requests' } }, { status: 429, headers: { 'retry-after': String(Math.ceil((h.reset - now) / 1000)) } }) : null;
}
