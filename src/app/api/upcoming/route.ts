import { NextResponse } from 'next/server';
import { fail, limited, providers } from '@/server/providers';
import { tmdbImage } from '@/providers/tmdb';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const rl = limited(req); if (rl) return rl;
  const p = providers();
  if (!p.tmdb.configured) return NextResponse.json({ data: [], configured: false });
  try {
    const r = await p.tmdb.upcoming();
    return NextResponse.json({ configured: true, data: r.results.map((x) => ({ id: `tmdb:movie:${x.id}`, kind: 'movie', title: x.title ?? '', date: x.release_date || undefined, poster: tmdbImage(x.poster_path, 'w342') })) });
  } catch (e) { return fail(e); }
}
