import type { ZodType } from 'zod';

export type ProviderErrorCode = 'not_configured' | 'rate_limited' | 'not_found' | 'upstream' | 'invalid_response' | 'timeout' | 'network';

export class ProviderError extends Error {
  constructor(public provider: string, public code: ProviderErrorCode, message: string, public status?: number, public retryAfterMs?: number) {
    super(`[${provider}] ${message}`);
    this.name = 'ProviderError';
  }
  get httpStatus(): number {
    return { not_configured: 501, rate_limited: 429, not_found: 404, upstream: 502, invalid_response: 502, timeout: 504, network: 502 }[this.code];
  }
}

/** Small TTL cache with a size cap (oldest-first eviction). */
export class TtlCache<V> {
  private m = new Map<string, { v: V; exp: number }>();
  constructor(private max = 500, private now: () => number = Date.now) {}
  get(k: string): V | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (e.exp < this.now()) { this.m.delete(k); return undefined; }
    return e.v;
  }
  set(k: string, v: V, ttlMs: number) {
    if (this.m.size >= this.max) this.m.delete(this.m.keys().next().value as string);
    this.m.set(k, { v, exp: this.now() + ttlMs });
  }
  get size() { return this.m.size; }
}

/** Token-bucket limiter: at most `perSecond` request starts per second, queueing the rest. */
export class RateLimiter {
  private tokens: number;
  private last: number;
  constructor(private perSecond: number, private now: () => number = Date.now, private sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {
    this.tokens = perSecond; this.last = now();
  }
  async take(): Promise<void> {
    for (;;) {
      const t = this.now();
      this.tokens = Math.min(this.perSecond, this.tokens + ((t - this.last) / 1000) * this.perSecond);
      this.last = t;
      if (this.tokens >= 1) { this.tokens -= 1; return; }
      await this.sleep(Math.ceil(((1 - this.tokens) / this.perSecond) * 1000));
    }
  }
}

export interface ClientOptions {
  provider: string; baseUrl: string; headers?: () => Record<string, string>; query?: () => Record<string, string>;
  perSecond?: number; ttlMs?: number; timeoutMs?: number; retries?: number; fetchImpl?: typeof fetch; cache?: TtlCache<unknown>;
  sleep?: (ms: number) => Promise<void>;
}

export interface JsonClient {
  get<T>(path: string, schema: ZodType<T>, params?: Record<string, string | number | undefined>, opts?: { ttlMs?: number }): Promise<T>;
}

/**
 * Typed JSON client shared by every provider adapter: validation, caching, rate limiting, timeouts, and retries with
 * back-off that honours Retry-After. Failures become ProviderError so callers can degrade gracefully.
 */
export function createClient(o: ClientOptions): JsonClient {
  const cache = o.cache ?? new TtlCache<unknown>();
  const limiter = new RateLimiter(o.perSecond ?? 4, Date.now, o.sleep);
  const doFetch = o.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  return {
    async get<T>(path: string, schema: ZodType<T>, params: Record<string, string | number | undefined> = {}, opts: { ttlMs?: number } = {}): Promise<T> {
      const url = new URL(o.baseUrl.replace(/\/$/, '') + path);
      for (const [k, v] of Object.entries({ ...(o.query?.() ?? {}), ...params })) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
      // The cache key must never include secrets, so strip query keys that carry credentials.
      const safeKey = new URL(url); for (const k of ['api_key', 'apikey']) safeKey.searchParams.delete(k);
      const key = `${o.provider}:${safeKey.pathname}${safeKey.search}`;
      const hit = cache.get(key);
      if (hit !== undefined) return hit as T;

      const attempts = (o.retries ?? 2) + 1;
      let lastErr: ProviderError | undefined;
      for (let i = 0; i < attempts; i++) {
        await limiter.take();
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 8000);
        try {
          const res = await doFetch(url, { headers: { accept: 'application/json', ...(o.headers?.() ?? {}) }, signal: ctl.signal });
          if (res.status === 404) throw new ProviderError(o.provider, 'not_found', `Not found: ${path}`, 404);
          if (res.status === 429 || res.status >= 500) {
            const ra = Number(res.headers.get('retry-after'));
            const wait = Number.isFinite(ra) && ra > 0 ? ra * 1000 : 400 * 2 ** i;
            lastErr = new ProviderError(o.provider, res.status === 429 ? 'rate_limited' : 'upstream', `HTTP ${res.status}`, res.status, wait);
            if (i < attempts - 1) { await sleep(Math.min(wait, 5000)); continue; }
            throw lastErr;
          }
          if (!res.ok) throw new ProviderError(o.provider, 'upstream', `HTTP ${res.status}`, res.status);
          const json: unknown = await res.json();
          const parsed = schema.safeParse(json);
          if (!parsed.success) throw new ProviderError(o.provider, 'invalid_response', `Unexpected response shape: ${parsed.error.issues[0]?.path.join('.') || 'root'} ${parsed.error.issues[0]?.message ?? ''}`);
          cache.set(key, parsed.data, opts.ttlMs ?? o.ttlMs ?? 10 * 60_000);
          return parsed.data;
        } catch (e) {
          if (e instanceof ProviderError) throw e;
          const aborted = e instanceof Error && e.name === 'AbortError';
          lastErr = new ProviderError(o.provider, aborted ? 'timeout' : 'network', aborted ? 'Request timed out' : `Network error: ${e instanceof Error ? e.message : String(e)}`);
          if (i < attempts - 1) { await sleep(300 * 2 ** i); continue; }
          throw lastErr;
        } finally { clearTimeout(timer); }
      }
      throw lastErr ?? new ProviderError(o.provider, 'upstream', 'Unknown failure');
    },
  };
}
