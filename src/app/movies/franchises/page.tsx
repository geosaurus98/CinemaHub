'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useApp } from '@/components/Providers';
import { Empty, PageHeader } from '@/components/ui';
import { formatHours } from '@/lib/dates';
import { allFranchises } from '@/lib/franchise';

export default function FranchisesPage() {
  const { catalog, entries } = useApp();
  const list = useMemo(() => allFranchises(catalog, entries), [catalog, entries]);
  return (
    <>
      <PageHeader title="Franchises & universes" sub="Collections with release order, story order and your progress." />
      {list.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((f) => (
        <Link key={f.id} href={`/movies/franchises/${encodeURIComponent(f.id)}`} className="rounded-xl border border-line bg-raised p-4 hover:bg-sunken">
          <div className="font-display text-lg font-semibold">{f.name}</div><div className="text-xs text-muted">{f.releaseOrder.length} films · {formatHours(f.totalMinutes)}{f.storyDiffersFromRelease ? ' · story order differs' : ''}</div>
          <div className="mt-3 h-1.5 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${(f.watched.length / f.releaseOrder.length) * 100}%` }} /></div><div className="mt-1 text-xs text-muted">{f.watched.length}/{f.releaseOrder.length} watched</div></Link>))}</div>
        : <Empty title="No franchises found">Collections appear when two or more films share one.</Empty>}
    </>
  );
}
