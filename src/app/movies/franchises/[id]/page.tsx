'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Bars } from '@/components/charts';
import { useApp } from '@/components/Providers';
import { Badge, Btn, Card, Chip, Empty, PageHeader, Section, TitleCard } from '@/components/ui';
import { PROVIDER_LABELS } from '@/lib/catalog';
import { formatHours, formatRuntime, usd } from '@/lib/dates';
import { franchiseSummary } from '@/lib/franchise';
import { isWatched } from '@/lib/library';

export default function FranchisePage() {
  const { id: raw } = useParams<{ id: string }>();
  const id = decodeURIComponent(raw);
  const { catalog, entries, entryMap } = useApp();
  const f = useMemo(() => franchiseSummary(id, catalog, entries), [id, catalog, entries]);
  const [order, setOrder] = useState<'release' | 'story'>('release');
  if (!f) return <Empty title="Franchise not found" action={<Link href="/movies/franchises"><Btn>All franchises</Btn></Link>} />;
  const list = order === 'story' && f.storyOrder ? f.storyOrder : f.releaseOrder;
  const col = catalog.collections.get(id);
  const nextUp = list.find((t) => !isWatched(entryMap.get(t.id)));
  return (
    <>
      <PageHeader title={f.name} sub={`${f.releaseOrder.length} films · ${formatHours(f.totalMinutes)} total${f.unknownRuntime ? ` (${f.unknownRuntime} without a runtime)` : ''} · ${f.watched.length} watched · ${formatHours(f.remainingMinutes)} to go`} />
      <Card className="mb-6"><h2 className="font-display text-lg font-semibold">Recommended viewing order</h2><p className="mt-1 text-sm">{f.recommended.explanation}</p>{col?.storyOrderNote && <p className="mt-2 text-xs text-muted">{col.storyOrderNote}</p>}
        {nextUp && <p className="mt-2 text-sm">Next up: <Link className="font-medium text-accent hover:underline" href={`/movies/${encodeURIComponent(nextUp.id)}`}>{nextUp.title}</Link></p>}</Card>
      <div className="mb-4 flex gap-1.5">
        <Chip active={order === 'release'} onClick={() => setOrder('release')}>Release order</Chip>
        <Chip active={order === 'story'} disabled={!f.storyOrder} onClick={() => setOrder('story')}>Story order{f.storyOrder ? '' : ' (not documented)'}</Chip></div>
      <ol className="mb-8 space-y-2">{list.map((t, i) => (
        <li key={t.id}><Card className="flex items-center gap-4 p-3"><span className="w-8 text-center font-display text-2xl text-muted">{i + 1}</span><div className="w-12 shrink-0"><TitleCard title={t} compact /></div>
          <div className="min-w-0 flex-1 text-sm"><div className="font-medium">{t.title}</div><div className="text-xs text-muted">{t.year} · {formatRuntime(t.runtime)}{order === 'story' && t.storyOrder != null ? ` · story #${t.storyOrder}` : ''}</div></div>
          {isWatched(entryMap.get(t.id)) ? <Badge tone="good">Watched</Badge> : <Badge tone="muted">To watch</Badge>}</Card></li>))}</ol>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Timeline" id="timeline"><Card><ol className="relative ml-2 space-y-3 border-l border-line pl-4">{f.timeline.map((y) => <li key={y.year}><span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-accent" /><div className="text-sm font-semibold tabular-nums">{y.year}</div><div className="text-sm text-muted">{y.titles.map((t) => t.title).join(' · ')}</div></li>)}</ol></Card></Section>
        <Section title="Ratings" id="ratings" hint="Averages are computed within a single provider only."><Card>{f.ratingByProvider.length ? <ul className="space-y-1 text-sm">{f.ratingByProvider.map((r) => <li key={r.provider} className="flex justify-between"><span>{PROVIDER_LABELS[r.provider] ?? r.provider}</span><span className="tabular-nums">{r.average}/{r.scale} <span className="text-xs text-muted">({r.count} films)</span></span></li>)}</ul> : <p className="text-sm text-muted italic">No ratings available.</p>}</Card></Section>
        <Section title="Box office" id="boxoffice" hint="Worldwide gross (USD) where available. Revenue reflects reach and era, not quality."><Card>
          {f.boxOffice.length ? <Bars horizontal data={f.boxOffice.map((b) => ({ name: b.title.replace(/^Star Wars: Episode [IVX]+ – /, '').slice(0, 24), 'USD millions': Math.round(b.revenue / 1e6) }))} x="name" y="USD millions" height={160} /> : <p className="text-sm text-muted italic">No box office figures supplied.</p>}
          {f.boxOffice.length > 0 && f.boxOfficeMissing.length > 0 && <p className="mt-2 text-xs text-muted">No figure for: {f.boxOfficeMissing.join(', ')} (unknown, not zero). Shown: {f.boxOffice.map((b) => `${b.title} ${usd(b.revenue)}`).join('; ')}.</p>}</Card></Section>
      </div>
    </>
  );
}
