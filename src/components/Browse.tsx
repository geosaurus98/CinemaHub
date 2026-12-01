'use client';

import { useMemo, useState } from 'react';
import { languageName, regionName } from '@/lib/catalog';
import { emptyFilters, facetsOf, filterTitles, type Filters } from '@/lib/filters';
import { LIST_KEYS, LIST_LABELS, STREAMING_SERVICES, type LibraryEntry, type Title } from '@/lib/types';
import { useApp } from './Providers';
import { Btn, Chip, Empty, Field, Grid, inputCls, Pager, TitleCard } from './ui';

const SORTS: { v: Filters['sort']; l: string }[] = [
  { v: 'relevance', l: 'Best match' }, { v: 'rating', l: 'Highest rated' }, { v: 'year-desc', l: 'Newest' }, { v: 'year-asc', l: 'Oldest' },
  { v: 'title', l: 'Title A–Z' }, { v: 'runtime', l: 'Shortest' }, { v: 'added', l: 'Recently added' }, { v: 'personal', l: 'My rating' },
];

export function FilterBar({ f, set, titles, entries, library }: { f: Filters; set: (p: Partial<Filters>) => void; titles: Title[]; entries: LibraryEntry[]; library?: boolean }) {
  const [open, setOpen] = useState(false);
  const fac = useMemo(() => facetsOf(titles, entries), [titles, entries]);
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const active = f.genres.length + f.decades.length + f.languages.length + f.countries.length + f.services.length + (f.director ? 1 : 0) + (f.actor ? 1 : 0) + (f.minRating ? 1 : 0) + (f.maxRuntime ? 1 : 0) + (f.minPersonal ? 1 : 0) + (f.priority ? 1 : 0) + (f.tag ? 1 : 0) + (f.list !== 'any' ? 1 : 0) + (f.watched !== 'any' ? 1 : 0) + (f.addedFrom || f.addedTo ? 1 : 0);
  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Title, actor or director" aria-label="Filter by text" className={`${inputCls} max-w-xs`} />
        <select value={f.sort} onChange={(e) => set({ sort: e.target.value as Filters['sort'] })} aria-label="Sort" className={`${inputCls} w-auto`}>{SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select>
        <Btn onClick={() => setOpen((o) => !o)} aria-expanded={open}>Filters{active ? ` (${active})` : ''}</Btn>
        {active > 0 && <Btn variant="ghost" onClick={() => set({ ...emptyFilters(), q: f.q, sort: f.sort, kind: f.kind })}>Clear filters</Btn>}
      </div>
      <div className="flex flex-wrap gap-1.5">{fac.genres.slice(0, 14).map((g) => <Chip key={g} active={f.genres.includes(g)} onClick={() => set({ genres: toggle(f.genres, g) })}>{g}</Chip>)}</div>
      {open && (
        <div className="grid gap-4 rounded-xl border border-line bg-raised p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Decade"><div className="flex flex-wrap gap-1">{fac.decades.map((d) => <Chip key={d} active={f.decades.includes(d)} onClick={() => set({ decades: toggle(f.decades, d) })}>{d}s</Chip>)}</div></Field>
          <Field label={`Max runtime: ${f.maxRuntime ? `${f.maxRuntime} min` : 'any'}`}><input type="range" min={60} max={240} step={10} value={f.maxRuntime ?? 240} onChange={(e) => set({ maxRuntime: Number(e.target.value) >= 240 ? undefined : Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></Field>
          <Field label={`Min external rating: ${f.minRating || 'any'}`}><input type="range" min={0} max={9} step={0.5} value={f.minRating} onChange={(e) => set({ minRating: Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></Field>
          <Field label="Director"><select value={f.director} onChange={(e) => set({ director: e.target.value })} className={inputCls}><option value="">Any</option>{fac.directors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
          <Field label="Actor"><select value={f.actor} onChange={(e) => set({ actor: e.target.value })} className={inputCls}><option value="">Any</option>{fac.actors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
          <Field label="Language"><div className="flex flex-wrap gap-1">{fac.languages.map((l) => <Chip key={l} active={f.languages.includes(l)} onClick={() => set({ languages: toggle(f.languages, l) })}>{languageName(l)}</Chip>)}</div></Field>
          <Field label="Country"><div className="flex flex-wrap gap-1">{fac.countries.map((c) => <Chip key={c} active={f.countries.includes(c)} onClick={() => set({ countries: toggle(f.countries, c) })}>{regionName(c)}</Chip>)}</div></Field>
          <Field label="Streaming provider (only where availability is known)"><div className="flex flex-wrap gap-1">{STREAMING_SERVICES.slice(0, 8).map((s) => <Chip key={s} active={f.services.includes(s)} onClick={() => set({ services: toggle(f.services, s) })}>{s}</Chip>)}</div></Field>
          {library && <>
            <Field label="List"><select value={f.list} onChange={(e) => set({ list: e.target.value as Filters['list'] })} className={inputCls}><option value="any">Any</option>{LIST_KEYS.map((l) => <option key={l} value={l}>{LIST_LABELS[l]}</option>)}</select></Field>
            <Field label="Watched"><select value={f.watched} onChange={(e) => set({ watched: e.target.value as Filters['watched'] })} className={inputCls}><option value="any">Any</option><option value="yes">Watched</option><option value="no">Not watched</option></select></Field>
            <Field label={`Min personal rating: ${f.minPersonal || 'any'}`}><input type="range" min={0} max={10} step={0.5} value={f.minPersonal} onChange={(e) => set({ minPersonal: Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></Field>
            <Field label="Min priority"><select value={f.priority} onChange={(e) => set({ priority: Number(e.target.value) })} className={inputCls}><option value={0}>Any</option><option value={1}>Low+</option><option value={2}>Medium+</option><option value={3}>High</option></select></Field>
            <Field label="Tag"><select value={f.tag} onChange={(e) => set({ tag: e.target.value })} className={inputCls}><option value="">Any</option>{fac.tags.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Added from"><input type="date" value={f.addedFrom ?? ''} onChange={(e) => set({ addedFrom: e.target.value || undefined })} className={inputCls} /></Field>
            <Field label="Added to"><input type="date" value={f.addedTo ?? ''} onChange={(e) => set({ addedTo: e.target.value || undefined })} className={inputCls} /></Field>
          </>}
        </div>)}
    </div>
  );
}

export function BrowseGrid({ base, kind, library, initial }: { base?: Title[]; kind?: 'movie' | 'tv'; library?: boolean; initial?: Partial<Filters> }) {
  const { catalog, entries, entryMap, availability } = useApp();
  const [f, setF] = useState<Filters>({ ...emptyFilters(), kind: kind ?? 'any', ...initial });
  const pool = base ?? catalog.titles;
  const result = useMemo(() => filterTitles(pool, f, { entries: entryMap, availability }), [pool, f, entryMap, availability]);
  return (
    <>
      <FilterBar f={f} set={(p) => setF((x) => ({ ...x, ...p }))} titles={pool} entries={entries} library={library} />
      <p className="mb-3 text-xs text-muted" aria-live="polite">{result.length} title{result.length === 1 ? '' : 's'}{f.services.length > 0 ? ' · titles without availability data are excluded from provider filters' : ''}</p>
      {result.length ? <Pager items={result}>{(page) => <Grid>{page.map((t) => <TitleCard key={t.id} title={t} />)}</Grid>}</Pager> : <Empty title="No titles match these filters" action={<Btn onClick={() => setF({ ...emptyFilters(), kind: kind ?? 'any' })}>Clear filters</Btn>} />}
    </>
  );
}
