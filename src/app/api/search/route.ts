import { NextResponse } from 'next/server';
import { fail, limited, providers } from '@/server/providers';
import { tmdbImage } from '@/providers/tmdb';

export const dynamic = 'force-dynamic';

export interface SearchHit { id: string; kind: 'movie' | 'tv'; title: string; year?: number; poster?: string; overview?: string; rating?: number; provider: 'tmdb' | 'tvmaze' }

export async function GET(req: Request) {
  const rl = limited(req); if (rl) return rl;
  const q = new URL(req.url).searchParams.get('q')?.trim() ?? '';
  if (q.length < 2) return NextResponse.json({ data: [], warnings: [] });
  const p = providers();
  const warnings: string[] = [];
  const hits: SearchHit[] = [];
  try {
    if (p.tmdb.configured) {
      const r = await p.tmdb.search(q);
      for (const x of r.results) {
        if (x.media_type !== 'movie' && x.media_type !== 'tv') continue;
        const date = x.release_date || x.first_air_date;
        hits.push({ id: `tmdb:${x.media_type}:${x.id}`, kind: x.media_type, title: (x.title ?? x.name ?? '').trim(), year: date ? Number(date.slice(0, 4)) : undefined, poster: tmdbImage(x.poster_path, 'w342'), overview: x.overview ?? undefined, rating: x.vote_average || undefined, provider: 'tmdb' });
      }
    } else {
      warnings.push('TMDB is not configured; showing TV results from TVmaze only. Set TMDB_API_READ_TOKEN to search films.');
      for (const r of (await p.tvmaze.search(q)).slice(0, 10)) hits.push({ id: r.title.id, kind: 'tv', title: r.title.title, year: r.title.year, poster: r.title.poster, overview: r.title.overview, rating: r.title.ratings[0]?.score, provider: 'tvmaze' });
    }
    return NextResponse.json({ data: hits.filter((h) => h.title), warnings });
  } catch (e) { return fail(e); }
}
