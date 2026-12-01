import { NextResponse } from 'next/server';
import { fail, limited, providers } from '@/server/providers';
import { tmdbImage } from '@/providers/tmdb';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const rl = limited(req); if (rl) return rl;
  const p = providers();
  if (!p.tmdb.configured) return NextResponse.json({ data: [], configured: false });
  try {
    const kind = new URL(req.url).searchParams.get('kind') === 'tv' ? 'tv' : 'movie';
    const r = await p.tmdb.trending(kind);
    return NextResponse.json({ configured: true, data: r.results.map((x) => ({ id: `tmdb:${kind}:${x.id}`, kind, title: x.title ?? x.name ?? '', year: (x.release_date || x.first_air_date) ? Number((x.release_date || x.first_air_date)!.slice(0, 4)) : undefined, poster: tmdbImage(x.poster_path, 'w342'), rating: x.vote_average || undefined })) });
  } catch (e) { return fail(e); }
}
