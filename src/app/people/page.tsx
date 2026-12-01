'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ForceGraph } from '@/components/charts';
import { useApp } from '@/components/Providers';
import { Btn, Card, Chip, Empty, Field, inputCls, PageHeader, Section, personHref } from '@/components/ui';
import { degrees, shortestConnection, suggestedChallenges, type PathStep } from '@/lib/graph';

export default function PeoplePage() {
  const { catalog, entries } = useApp();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'all' | 'director' | 'cast'>('all');
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [path, setPath] = useState<PathStep[] | null | undefined>(undefined);

  const people = useMemo(() => {
    const all = [...catalog.people.values()].filter((p) => role === 'all' || p.roles.some((r) => r.role === role));
    const n = q.trim().toLowerCase();
    return (n ? all.filter((p) => p.name.toLowerCase().includes(n)) : all).sort((x, y) => y.roles.length - x.roles.length || x.name.localeCompare(y.name));
  }, [catalog, q, role]);
  const options = useMemo(() => [...catalog.people.values()].filter((p) => p.roles.length >= 2).sort((x, y) => x.name.localeCompare(y.name)), [catalog]);
  const challenges = useMemo(() => suggestedChallenges(catalog, entries, 6), [catalog, entries]);
  const net = useMemo(() => {
    if (!path) return { nodes: [], links: [] };
    const nodes = path.map((s) => ({ id: s.type === 'person' ? s.id : s.id, label: s.type === 'person' ? s.name : s.title, type: s.type, weight: 1 })) as import('@/lib/graph').NetNode[];
    return { nodes, links: nodes.slice(1).map((n, i) => ({ source: nodes[i]!.id, target: n.id })) };
  }, [path]);

  return (
    <>
      <PageHeader title="People" sub="Actors, directors and writers: filmographies, collaborators and connections." />
      <Section title="Connect two people" id="connect" hint="Shortest chain of shared films (directors, writers and cast all count).">
        <Card><div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="From"><select value={a} onChange={(e) => { setA(e.target.value); setPath(undefined); }} className={inputCls}><option value="">Choose…</option>{options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="To"><select value={b} onChange={(e) => { setB(e.target.value); setPath(undefined); }} className={inputCls}><option value="">Choose…</option>{options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <div className="flex items-end"><Btn variant="primary" disabled={!a || !b} onClick={() => setPath(shortestConnection(catalog, a, b))}>Find connection</Btn></div></div>
          {path === null && <p className="mt-3 text-sm" role="status">No connection through the films in your catalogue.</p>}
          {path && <div className="mt-4" role="status"><p className="mb-2 text-sm font-medium">{degrees(path) === 0 ? 'Same person.' : `${degrees(path)} degree${degrees(path) === 1 ? '' : 's'} of separation`}</p>
            <ol className="flex flex-wrap items-center gap-1.5 text-sm">{path.map((s, i) => <li key={i} className="flex items-center gap-1.5">{i > 0 && <span className="text-muted" aria-hidden="true">→</span>}{s.type === 'person' ? <Link href={personHref(s.id)} className="rounded-full border border-accent px-2.5 py-0.5 font-medium hover:bg-accent-soft">{s.name}</Link> : <span className="rounded-md bg-sunken px-2 py-0.5">🎞 {s.title}{s.year ? ` (${s.year})` : ''}</span>}</li>)}</ol>
            {path.length > 1 && <div className="mt-3"><ForceGraph nodes={net.nodes} links={net.links} height={260} /></div>}</div>}</Card>
      </Section>

      <Section title="Filmography challenges" id="challenges" hint="Watch every film by a director in your catalogue."><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{challenges.map((c) => (
        <Link key={c.id} href={personHref(c.personId)} className="rounded-xl border border-line bg-raised p-4 hover:bg-sunken"><div className="flex justify-between text-sm"><span className="font-medium">Every {c.name} film</span><span className="tabular-nums text-muted">{c.watched}/{c.total}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${c.percent}%` }} /></div></Link>))}</div></Section>

      <Section title="Browse people" id="browse">
        <div className="mb-3 flex flex-wrap items-center gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search people" className={`${inputCls} max-w-xs`} />
          {(['all', 'director', 'cast'] as const).map((r) => <Chip key={r} active={role === r} onClick={() => setRole(r)}>{{ all: 'Everyone', director: 'Directors', cast: 'Actors' }[r]}</Chip>)}</div>
        {people.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{people.slice(0, 120).map((p) => <Link key={p.id} href={personHref(p.id)} className="rounded-lg border border-line bg-raised p-3 hover:bg-sunken"><div className="text-sm font-medium">{p.name}</div><div className="text-xs text-muted">{p.roles.length} credit{p.roles.length === 1 ? '' : 's'}</div></Link>)}</div> : <Empty title="No people match" />}
        {people.length > 120 && <p className="mt-2 text-xs text-muted">Showing the 120 most credited. Refine your search to see more.</p>}
      </Section>
    </>
  );
}
