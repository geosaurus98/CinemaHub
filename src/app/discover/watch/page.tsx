'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DiscoverTabs } from '@/components/DiscoverTabs';
import { useApp } from '@/components/Providers';
import { Badge, Btn, Card, Chip, Empty, Field, inputCls, PageHeader, Poster, Section, titleHref } from '@/components/ui';
import { languageName } from '@/lib/catalog';
import { applyPreset, defaultCriteria, MOODS, PRESETS, randomPick, whatToWatch, type Criteria, type Mood, type WywResult } from '@/lib/wyw';
import { STREAMING_SERVICES } from '@/lib/types';

function ResultCard({ r }: { r: WywResult }) {
  const { actions } = useApp();
  return (
    <Card className="flex gap-4">
      <div className="w-24 shrink-0 sm:w-28"><Link href={titleHref(r.title)}><Poster title={r.title} /></Link></div>
      <div className="min-w-0 flex-1">
        <Link href={titleHref(r.title)} className="font-display text-lg font-semibold leading-tight hover:underline">{r.title.title.replace(/\s*\(fictional.*\)/, '')}</Link>
        <div className="text-xs text-muted">{r.title.year} · {r.episode ? `S${r.episode.season}E${r.episode.number} · ` : ''}{r.runtimeMinutes ? `${r.runtimeMinutes} min` : 'runtime unknown'} · {r.title.genres.slice(0, 3).join(', ')}</div>
        <ul className="mt-2 space-y-0.5 text-sm">{r.reasons.map((x) => <li key={x}>• {x}</li>)}</ul>
        {r.availability === 'unknown' && <div className="mt-1"><Badge tone="muted">Streaming availability unknown</Badge></div>}
        {r.availability === 'available' && <div className="mt-1"><Badge tone="good">On your service</Badge></div>}
        <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={() => actions.setList(r.title.id, 'want', true)}>+ Watchlist</Btn><Btn onClick={() => actions.feedback(r.title.id, 'not_interested')}>Not interested</Btn><Btn onClick={() => actions.feedback(r.title.id, 'seen')}>I’ve seen it</Btn></div>
      </div>
    </Card>
  );
}

export default function WatchPage() {
  const { catalog, entries, progress, feedback, settings, availability, today } = useApp();
  const [c, setC] = useState<Criteria>(() => ({ ...defaultCriteria(), services: settings.services }));
  const [results, setResults] = useState<WywResult[] | null>(null);
  const [label, setLabel] = useState('');
  const ctx = useMemo(() => ({ catalog, entries, progress, feedback, settings, availability, today }), [catalog, entries, progress, feedback, settings, availability, today]);
  const genres = useMemo(() => [...new Set(catalog.titles.flatMap((t) => t.genres))].sort(), [catalog]);
  const langs = useMemo(() => [...new Set(catalog.titles.flatMap((t) => t.languages))].sort(), [catalog]);
  const toggle = (k: 'genres' | 'services' | 'languages', v: string) => setC((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  const run = (crit: Criteria, why = 'Your picks') => { setLabel(why); setResults(whatToWatch(crit, ctx, 5)); };
  const surprise = (crit: Criteria) => { const p = randomPick(crit, ctx); setLabel('Random pick within your constraints'); setResults(p ? [p] : []); };

  return (
    <>
      <PageHeader title="What should I watch?" sub="Tell me the situation; I’ll explain every pick." />
      <DiscoverTabs />
      <Section title="Quick presets" id="presets"><div className="flex flex-wrap gap-2">{PRESETS.map((p) => <Chip key={p.id} title={p.description} onClick={() => { const crit = applyPreset(c, p); setC(crit); p.random ? surprise(crit) : run(crit, p.label); }}>{p.label}</Chip>)}</div></Section>
      <Section title="Fine-tune" id="tune">
        <Card className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Field label={`Time available: ${c.maxMinutes ? `${c.maxMinutes} min` : 'any'}`}><input type="range" min={60} max={240} step={15} value={c.maxMinutes ?? 240} onChange={(e) => setC({ ...c, maxMinutes: Number(e.target.value) >= 240 ? undefined : Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></Field>
          <Field label="Mood"><div className="flex flex-wrap gap-1">{(Object.keys(MOODS) as Mood[]).map((m) => <Chip key={m} active={c.mood === m} onClick={() => setC({ ...c, mood: m })}>{MOODS[m].label}</Chip>)}</div></Field>
          <Field label="Watching"><div className="flex flex-wrap gap-1">{([['film', 'A film'], ['episode', 'A TV episode'], ['series', 'Start a series'], ['any', 'Anything']] as const).map(([k, l]) => <Chip key={k} active={c.format === k} onClick={() => setC({ ...c, format: k })}>{l}</Chip>)}</div></Field>
          <Field label="Genres"><div className="flex flex-wrap gap-1">{genres.slice(0, 16).map((g) => <Chip key={g} active={c.genres.includes(g)} onClick={() => toggle('genres', g)}>{g}</Chip>)}</div></Field>
          <Field label={`Minimum rating: ${c.minRating || 'any'}`} hint="Uses each title’s own provider score."><input type="range" min={0} max={9} step={0.5} value={c.minRating} onChange={(e) => setC({ ...c, minRating: Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></Field>
          <Field label="Release period"><div className="flex items-center gap-2"><input type="number" placeholder="From" value={c.yearFrom ?? ''} onChange={(e) => setC({ ...c, yearFrom: e.target.value ? Number(e.target.value) : undefined })} className={inputCls} aria-label="From year" /><span>–</span><input type="number" placeholder="To" value={c.yearTo ?? ''} onChange={(e) => setC({ ...c, yearTo: e.target.value ? Number(e.target.value) : undefined })} className={inputCls} aria-label="To year" /></div></Field>
          <Field label="Languages"><div className="flex flex-wrap gap-1">{langs.map((l) => <Chip key={l} active={c.languages.includes(l)} onClick={() => toggle('languages', l)}>{languageName(l)}</Chip>)}</div></Field>
          <Field label="My streaming services" hint="Titles with unknown availability are flagged, not hidden."><div className="flex flex-wrap gap-1">{STREAMING_SERVICES.slice(0, 8).map((s) => <Chip key={s} active={c.services.includes(s)} onClick={() => toggle('services', s)}>{s}</Chip>)}</div>{c.services.length > 0 && <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={!!c.strictStreaming} onChange={(e) => setC({ ...c, strictStreaming: e.target.checked })} />Hide titles whose availability is unknown</label>}</Field>
          <Field label="Who’s watching"><div className="flex gap-1"><Chip active={!c.group} onClick={() => setC({ ...c, group: false })}>Just me</Chip><Chip active={c.group} onClick={() => setC({ ...c, group: true })}>A group</Chip></div></Field>
          <Field label={`Familiar ↔ novel: ${c.novelty < 0.34 ? 'familiar' : c.novelty > 0.66 ? 'adventurous' : 'balanced'}`}><input type="range" min={0} max={1} step={0.1} value={c.novelty} onChange={(e) => setC({ ...c, novelty: Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></Field>
          <div className="flex items-end gap-2"><Btn variant="primary" onClick={() => run(c)}>Suggest</Btn><Btn onClick={() => surprise(c)}>🎲 Random pick</Btn><Btn variant="ghost" onClick={() => { setC({ ...defaultCriteria(), services: settings.services }); setResults(null); }}>Reset</Btn></div>
        </Card>
      </Section>
      {results && (
        <Section title={label} id="results" hint={results.length ? `${results.length} suggestion${results.length === 1 ? '' : 's'}` : undefined}>
          {results.length ? <div className="grid gap-3 lg:grid-cols-2">{results.map((r) => <ResultCard key={r.title.id} r={r} />)}</div>
            : <Empty title="Nothing matches all of those constraints">Try a longer time window, fewer genres, a lower minimum rating, or switch off “hide unknown availability”.</Empty>}
          {results.length > 0 && <div className="mt-3"><Btn onClick={() => run(c, label)}>Show different suggestions</Btn></div>}
        </Section>)}
    </>
  );
}
