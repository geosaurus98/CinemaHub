'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BrowseGrid } from '@/components/Browse';
import { useApp } from '@/components/Providers';
import { Btn, Chip, Empty, PageHeader, Tabs, toast } from '@/components/ui';
import { exportCsv, isWatched } from '@/lib/library';
import { LIST_KEYS, LIST_LABELS, type ListKey, type Title } from '@/lib/types';
import { nzDateKey } from '@/lib/dates';

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function LibraryPage() {
  const { entries, catalog, actions, progress } = useApp();
  const [list, setList] = useState<ListKey | 'all'>('all');
  const counts = useMemo(() => Object.fromEntries(LIST_KEYS.map((l) => [l, entries.filter((e) => e.lists.includes(l)).length])) as Record<ListKey, number>, [entries]);
  const base = useMemo(() => {
    const ids = new Set(entries.filter((e) => list === 'all' || e.lists.includes(list)).map((e) => e.titleId));
    return catalog.titles.filter((t) => ids.has(t.id));
  }, [entries, catalog, list]);
  const missing = entries.filter((e) => !catalog.get(e.titleId)).length;
  const customLists = useMemo(() => [...new Set(entries.flatMap((e) => e.customLists))].sort(), [entries]);

  const stamp = nzDateKey();
  return (
    <>
      <PageHeader title="My Library" sub={`${entries.length} titles · ${entries.filter(isWatched).length} watched`}
        actions={<>
          <Btn onClick={() => { const csv = exportCsv(entries, catalog.byId); download(`cinemahub-library-${stamp}.csv`, csv, 'text/csv'); toast('Exported CSV'); }}>Export CSV</Btn>
          <Btn onClick={() => { download(`cinemahub-library-${stamp}.json`, JSON.stringify({ app: 'cinemahub-library', version: 1, exportedAt: new Date().toISOString(), library: entries, episodes: progress }, null, 2), 'application/json'); toast('Exported JSON'); }}>Export JSON</Btn>
          <Link href="/settings#import"><Btn variant="primary">Import</Btn></Link></>} />
      <Tabs current="/library" tabs={[{ href: '/library', label: 'Collection' }, { href: '/library/rankings', label: 'Rankings & tier lists' }]} />
      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Lists">
        <Chip active={list === 'all'} onClick={() => setList('all')}>All ({entries.length})</Chip>
        {LIST_KEYS.map((l) => <Chip key={l} active={list === l} onClick={() => setList(l)}>{LIST_LABELS[l]} ({counts[l]})</Chip>)}
      </div>
      {customLists.length > 0 && <p className="mb-3 text-xs text-muted">Custom lists: {customLists.join(', ')}</p>}
      {missing > 0 && <p className="mb-3 rounded-lg bg-accent-soft px-3 py-2 text-xs">{missing} library entr{missing === 1 ? 'y refers' : 'ies refer'} to titles that are not in the current catalogue (for example demo titles while demo data is off). Nothing is lost; turn demo data on in Settings to see them.</p>}
      {entries.length === 0 ? <Empty title="Your library is empty" action={<div className="flex gap-2"><Link href="/settings#import"><Btn variant="primary">Import my collection</Btn></Link><Link href="/movies"><Btn>Browse movies</Btn></Link><Btn onClick={() => actions.loadSample()}>Load sample data</Btn></div>}>Add films from any title page, or import from your Python movie manager, Letterboxd or IMDb.</Empty>
        : <BrowseGrid key={list} base={base as Title[]} library initial={{ sort: 'added' }} />}
    </>
  );
}
