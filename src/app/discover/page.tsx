'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { BrowseGrid } from '@/components/Browse';
import { DiscoverTabs } from '@/components/DiscoverTabs';
import { useApp } from '@/components/Providers';
import { Badge, DemoNotice, PageHeader, Poster, Section } from '@/components/ui';
import type { SearchHit } from '@/app/api/search/route';

function RemoteResults({ q }: { q: string }) {
  const { providers, catalog } = useApp();
  const [state, setState] = useState<{ hits: SearchHit[]; warnings: string[]; error?: string; loading: boolean }>({ hits: [], warnings: [], loading: false });
  useEffect(() => {
    if (q.trim().length < 2) return;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`).then(async (r) => ({ ok: r.ok, body: await r.json() as { data?: SearchHit[]; warnings?: string[]; error?: { message: string } } }))
        .then(({ ok, body }) => alive && setState({ hits: body.data ?? [], warnings: body.warnings ?? [], error: ok ? undefined : body.error?.message, loading: false }))
        .catch(() => alive && setState({ hits: [], warnings: [], error: 'You appear to be offline: showing local results only.', loading: false }));
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  if (q.trim().length < 2) return null;
  const local = new Set(catalog.titles.map((t) => t.id));
  const hits = state.hits.filter((h) => !local.has(h.id));
  return (
    <Section title="From metadata providers" id="remote" hint={providers && !providers.configured.tmdb ? 'TMDB is not configured: only TVmaze TV results are available.' : 'Open a result to fetch full details and save it to your catalogue.'}>
      {state.loading && <p className="text-sm text-muted" role="status">Searching providers…</p>}
      {state.error && <p className="text-sm text-muted">{state.error}</p>}
      {state.warnings.map((w) => <p key={w} className="mb-2 text-xs text-muted">{w}</p>)}
      {!state.loading && !state.error && hits.length === 0 && <p className="text-sm text-muted">No additional provider results.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {hits.map((h) => (
          <Link key={h.id} href={`/${h.kind === 'tv' ? 'tv' : 'movies'}/${encodeURIComponent(h.id)}`} className="flex gap-3 rounded-xl border border-line bg-raised p-3 hover:bg-sunken">
            <div className="w-14 shrink-0"><Poster title={{ title: h.title, poster: h.poster, hue: h.id.length * 47 % 360, year: h.year, kind: h.kind }} /></div>
            <div className="min-w-0"><div className="font-medium">{h.title}</div><div className="text-xs text-muted">{h.year ?? '—'} · {h.kind === 'tv' ? 'TV' : 'Film'} <Badge tone="muted">{h.provider}</Badge></div>{h.overview && <p className="mt-1 line-clamp-2 text-xs text-muted">{h.overview}</p>}</div>
          </Link>))}
      </div>
    </Section>
  );
}

function Inner() {
  const q = useSearchParams().get('q') ?? '';
  return (
    <>
      <PageHeader title="Discover" sub={q ? `Results for “${q}”` : 'Search, filter and explore.'} />
      <DiscoverTabs />
      <DemoNotice />
      <BrowseGrid key={q} initial={{ q }} />
      <div className="mt-8"><RemoteResults q={q} /></div>
    </>
  );
}

export default function DiscoverPage() { return <Suspense fallback={<p className="text-muted">Loading…</p>}><Inner /></Suspense>; }
