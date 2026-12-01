import { NextResponse } from 'next/server';
import { ProviderError } from '@/providers/http';
import { fail, limited, providers } from '@/server/providers';

export const dynamic = 'force-dynamic';

/**
 * Canonical title record. Primary provider (TMDB, or TVmaze for TV ids like `tvmaze:123`) supplies the core record;
 * OMDb ratings and Wikidata awards are optional enrichments whose failure never fails the request.
 */
export async function GET(req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  const rl = limited(req); if (rl) return rl;
  const { kind, id } = await ctx.params;
  if (kind !== 'movie' && kind !== 'tv') return NextResponse.json({ error: { code: 'bad_request', message: 'kind must be movie or tv' } }, { status: 400 });
  const p = providers();
  const warnings: string[] = [];
  try {
    const raw = decodeURIComponent(id);
    let title;
    if (raw.startsWith('tvmaze:') || (kind === 'tv' && !p.tmdb.configured)) title = await p.tvmaze.show(Number(raw.replace('tvmaze:', '')));
    else {
      const n = Number(raw.replace(/^tmdb:(movie|tv):/, ''));
      if (!Number.isInteger(n) || n <= 0) return NextResponse.json({ error: { code: 'bad_request', message: 'Invalid id' } }, { status: 400 });
      title = kind === 'movie' ? await p.tmdb.movie(n) : await p.tmdb.tv(n);
      if (kind === 'tv') {
        // TMDB episode ratings are sparse; fill gaps from TVmaze by IMDb id only when TVmaze can be matched exactly.
        warnings.push('Episode ratings come from TMDB user votes and may be missing for recent episodes.');
      }
    }
    const imdb = title.provenance.ids.imdb;
    if (imdb && p.omdb.configured) {
      try { const x = await p.omdb.byImdbId(imdb); title.ratings = [...title.ratings.filter((r) => !['imdb', 'rottentomatoes', 'metacritic'].includes(r.provider)), ...x.ratings]; if (x.awards) title.awards = [x.awards]; }
      catch (e) { warnings.push(e instanceof ProviderError ? `OMDb ratings unavailable (${e.code}).` : 'OMDb ratings unavailable.'); }
    }
    if (imdb && title.kind === 'movie') {
      try { const a = await p.wikidata.awardsFor(imdb); if (a.length) title.awards = [...(title.awards ?? []), ...a]; }
      catch { warnings.push('Awards from Wikidata unavailable right now.'); }
    }
    return NextResponse.json({ data: title, warnings });
  } catch (e) { return fail(e); }
}
