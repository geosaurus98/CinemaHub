import { NextResponse } from 'next/server';
import { fail, limited, providers } from '@/server/providers';

export const dynamic = 'force-dynamic';

/** Biography and birth details for a TMDB-sourced person id (`p:tmdb-123`). Anything else returns `data: null` (unknown, not an error). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const rl = limited(req); if (rl) return rl;
  const { id } = await ctx.params;
  const m = /^p:tmdb-(\d+)$/.exec(decodeURIComponent(id));
  const p = providers();
  if (!m || !p.tmdb.configured) return NextResponse.json({ data: null, reason: m ? 'TMDB is not configured.' : 'Biographies are only available for people sourced from TMDB.' });
  try { return NextResponse.json({ data: await p.tmdb.person(Number(m[1])) }); } catch (e) { return fail(e); }
}
