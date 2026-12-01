import type { CinemaDB } from '@/db/db';
import { TitleSchema, type Availability, type Title } from './types';

export type Fetch = typeof fetch;

export interface Loaded<T> { data: T | null; source: 'network' | 'cache' | 'none'; stale?: boolean; warnings: string[]; error?: string }

/**
 * Client-side loader with offline fallback: fresh network data is cached in IndexedDB; when the network or provider fails,
 * the last cached copy is returned and flagged stale so the UI can say so instead of showing an empty page.
 */
export async function loadTitle(db: CinemaDB, id: string, f: Fetch = fetch): Promise<Loaded<Title>> {
  const m = /^tmdb:(movie|tv):(\d+)$/.exec(id);
  const tv = /^tvmaze:(\d+)$/.exec(id);
  const cached = await db.titles.get(id);
  if (!m && !tv) return { data: cached ?? null, source: cached ? 'cache' : 'none', warnings: [] };
  const url = m ? `/api/title/${m[1]}/${m[2]}` : `/api/title/tv/${encodeURIComponent(id)}`;
  try {
    const res = await f(url);
    const body = (await res.json()) as { data?: unknown; warnings?: string[]; error?: { message?: string } };
    if (!res.ok || !body.data) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    const parsed = TitleSchema.safeParse(body.data);
    if (!parsed.success) throw new Error('Provider returned an unexpected record');
    await db.titles.put(parsed.data);
    return { data: parsed.data, source: 'network', warnings: body.warnings ?? [] };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    if (cached) return { data: cached, source: 'cache', stale: true, warnings: ['Showing saved data; could not refresh just now.'], error };
    return { data: null, source: 'none', warnings: [], error };
  }
}

export async function loadAvailability(db: CinemaDB, id: string, f: Fetch = fetch): Promise<Loaded<Availability> & { trailerKey?: string }> {
  const m = /^tmdb:(movie|tv):(\d+)$/.exec(id);
  const cached = await db.availability.get(id);
  if (!m) return { data: cached ?? null, source: cached ? 'cache' : 'none', warnings: [] };
  try {
    const res = await f(`/api/availability/${m[1]}/${m[2]}`);
    const body = (await res.json()) as { data?: Availability | null; trailer?: { key: string } | null; reason?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    if (body.data) await db.availability.put(body.data);
    return { data: body.data ?? null, source: 'network', warnings: body.reason ? [body.reason] : [], trailerKey: body.trailer?.key };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    return { data: cached ?? null, source: cached ? 'cache' : 'none', stale: !!cached, warnings: cached ? ['Showing the last saved availability; it may be out of date.'] : [], error };
  }
}

/** Availability older than this is flagged as possibly out of date. */
export const AVAILABILITY_STALE_MS = 3 * 24 * 3600_000;
export const isStale = (a: Pick<Availability, 'updatedAt'>, now = Date.now()) => now - new Date(a.updatedAt).getTime() > AVAILABILITY_STALE_MS;
