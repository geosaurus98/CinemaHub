import { NextResponse } from 'next/server';
import { fail, limited, providers, region } from '@/server/providers';

export const dynamic = 'force-dynamic';

/**
 * NZ streaming availability from TMDB watch/providers (JustWatch data). `data: null` means the provider has no record
 * for this region: the UI must show "unknown", never "not available".
 */
export async function GET(req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  const rl = limited(req); if (rl) return rl;
  const { kind, id } = await ctx.params;
  const n = Number(decodeURIComponent(id).replace(/^tmdb:(movie|tv):/, ''));
  if ((kind !== 'movie' && kind !== 'tv') || !Number.isInteger(n) || n <= 0) return NextResponse.json({ error: { code: 'bad_request', message: 'Invalid kind or id' } }, { status: 400 });
  const p = providers();
  try {
    if (!p.tmdb.configured) return NextResponse.json({ data: null, region: region(), reason: 'TMDB is not configured, so no availability data source is connected.' });
    const [availability, trailer] = await Promise.all([p.tmdb.availability(kind, n), p.tmdb.trailer(kind, n).catch(() => null)]);
    return NextResponse.json({ data: availability, trailer, region: region() });
  } catch (e) { return fail(e); }
}
