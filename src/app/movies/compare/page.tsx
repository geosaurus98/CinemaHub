'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { useApp } from '@/components/Providers';
import { Card, Empty, Field, inputCls, PageHeader, Poster } from '@/components/ui';
import { compareTitles } from '@/lib/compare';

function Inner() {
  const { catalog, entryMap } = useApp();
  const sp = useSearchParams();
  const films = useMemo(() => catalog.titles.filter((t) => t.kind === 'movie').sort((a, b) => a.title.localeCompare(b.title)), [catalog]);
  const [ids, setIds] = useState<string[]>([sp.get('a') ?? '', sp.get('b') ?? '']);
  const titles = ids.map((i) => catalog.get(i)).filter((t): t is NonNullable<typeof t> => !!t);
  const rows = useMemo(() => (titles.length >= 2 ? compareTitles(titles, entryMap) : []), [titles, entryMap]);
  return (
    <>
      <PageHeader title="Compare films" sub="Side by side. Scores from different providers are never merged, and box office never picks a winner." />
      <div className="mb-6 grid max-w-2xl gap-3 sm:grid-cols-2">
        {[0, 1].map((n) => <Field key={n} label={n === 0 ? 'Film A' : 'Film B'}><select value={ids[n]} onChange={(e) => setIds((p) => p.map((x, i) => (i === n ? e.target.value : x)))} className={inputCls}><option value="">Choose…</option>{films.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.year})</option>)}</select></Field>)}
      </div>
      {titles.length < 2 ? <Empty title="Pick two films to compare" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[32rem] text-sm"><thead><tr className="border-b border-line"><th className="w-40 p-3" />{titles.map((t) => <th key={t.id} className="p-3 text-left align-bottom"><div className="w-20"><Poster title={t} /></div><div className="mt-1 font-display text-base">{t.title}</div></th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.label} className="border-b border-line last:border-0 align-top"><th scope="row" className="p-3 text-left text-xs font-medium text-muted">{r.label}{r.note && <div className="mt-0.5 font-normal normal-case">{r.note}</div>}</th>{r.values.map((v, i) => <td key={i} className={`p-3 ${r.winner === i ? 'font-semibold text-good' : ''} ${v === 'Not available' || v === 'No data' ? 'text-muted italic' : ''}`}>{v}{r.winner === i ? ' ▲' : ''}</td>)}</tr>)}</tbody></table></Card>)}
    </>
  );
}
export default function ComparePage() { return <Suspense fallback={null}><Inner /></Suspense>; }
