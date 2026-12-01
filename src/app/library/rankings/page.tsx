'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp, useKv } from '@/components/Providers';
import { Btn, Card, Chip, Empty, PageHeader, Poster, Tabs, cx } from '@/components/ui';
import { decadeOf } from '@/lib/catalog';
import { candidatesFor, eloConfidence, eloOrder, emptyRanking, moveToTier, nextPair, recordComparison, syncTiers, TIERS, type RankItem, type RankingState, type Tier } from '@/lib/ranking';

const SCOPES = [['films', 'Films'], ['tv', 'TV series'], ['actors', 'Actors'], ['directors', 'Directors'], ['franchises', 'Franchises'], ['soundtracks', 'Soundtracks'], ['animated', 'Animated films']] as const;
const TIER_COLOUR: Record<string, string> = { S: '#e8a93c', A: '#8cc084', B: '#6fb1d8', C: '#a58bd6', D: '#d68b9f', F: '#8a8a8a', unranked: 'var(--muted)' };

function Tile({ item, selected, onClick, draggable, size = 'sm' }: { item: RankItem; selected?: boolean; onClick?: () => void; draggable?: boolean; size?: 'sm' | 'lg' }) {
  return (
    <button type="button" draggable={draggable} onClick={onClick} onDragStart={(e) => e.dataTransfer.setData('text/plain', item.id)} aria-pressed={selected} aria-label={`${item.label}${item.sublabel ? ` (${item.sublabel})` : ''}`} title={`${item.label}${item.sublabel ? ` (${item.sublabel})` : ''}`}
      className={cx('shrink-0 rounded-md text-left', size === 'sm' ? 'w-14' : 'w-full', selected && 'ring-2 ring-[var(--focus)]')}>
      <Poster title={{ title: item.label, hue: item.hue, year: undefined, kind: 'movie' }} className={size === 'sm' ? 'rounded-md !p-1' : ''} />
    </button>
  );
}

export default function RankingsPage() {
  const { catalog, entries } = useApp();
  const [base, setBase] = useState<string>('films');
  const [genre, setGenre] = useState('Drama'); const [decade, setDecade] = useState(1990); const [year, setYear] = useState(1999);
  const [mode, setMode] = useState<'tiers' | 'pairs' | 'order'>('tiers');
  const [watchedOnly, setWatchedOnly] = useState(false);
  const scope = base === 'genre' ? `genre:${genre}` : base === 'decade' ? `decade:${decade}` : base === 'year' ? `year:${year}` : base;
  const [state, setState] = useKv<RankingState>(`ranking:${scope}`, emptyRanking(scope));
  const [picked, setPicked] = useState<string | null>(null);

  const items = useMemo(() => candidatesFor(scope, catalog, entries, { watchedOnly }), [scope, catalog, entries, watchedOnly]);
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const genres = useMemo(() => [...new Set(catalog.titles.flatMap((t) => t.genres))].sort(), [catalog]);
  const decades = useMemo(() => [...new Set(catalog.titles.filter((t) => t.year).map((t) => decadeOf(t.year!)))].sort(), [catalog]);
  const years = useMemo(() => [...new Set(catalog.titles.filter((t) => t.year).map((t) => t.year!))].sort((a, b) => b - a), [catalog]);

  const tiers = useMemo(() => syncTiers(state.tierList, ids), [state.tierList, ids]);
  const order = useMemo(() => eloOrder(ids, state.elo), [ids, state.elo]);
  const [pair, setPair] = useState<[string, string] | null>(null);
  useEffect(() => { setPair(nextPair(ids, state.elo)); }, [ids, state.elo.history.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (id: string, tier: Tier | 'unranked') => { void setState((s) => ({ ...s, tierList: moveToTier(syncTiers(s.tierList, ids), id, tier) })); setPicked(null); };
  const choose = (winner: string | 'skip') => pair && setState((s) => ({ ...s, elo: recordComparison(s.elo, pair[0], pair[1], winner) }));
  const totalPairs = (ids.length * (ids.length - 1)) / 2;

  return (
    <>
      <PageHeader title="Rankings" sub="Your personal tier lists and head-to-head rankings. Saved on this device." />
      <Tabs current="/library/rankings" tabs={[{ href: '/library', label: 'Collection' }, { href: '/library/rankings', label: 'Rankings & tier lists' }]} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {SCOPES.map(([k, l]) => <Chip key={k} active={base === k} onClick={() => setBase(k)}>{l}</Chip>)}
        <Chip active={base === 'genre'} onClick={() => setBase('genre')}>By genre</Chip><Chip active={base === 'decade'} onClick={() => setBase('decade')}>By decade</Chip><Chip active={base === 'year'} onClick={() => setBase('year')}>By year</Chip>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        {base === 'genre' && <select value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre" className="rounded-lg border border-line bg-raised px-2 py-1">{genres.map((g) => <option key={g}>{g}</option>)}</select>}
        {base === 'decade' && <select value={decade} onChange={(e) => setDecade(Number(e.target.value))} aria-label="Decade" className="rounded-lg border border-line bg-raised px-2 py-1">{decades.map((d) => <option key={d} value={d}>{d}s</option>)}</select>}
        {base === 'year' && <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year" className="rounded-lg border border-line bg-raised px-2 py-1">{years.map((d) => <option key={d}>{d}</option>)}</select>}
        {['films', 'tv', 'animated', 'soundtracks', 'genre', 'decade', 'year'].includes(base) && <label className="flex items-center gap-2"><input type="checkbox" checked={watchedOnly} onChange={(e) => setWatchedOnly(e.target.checked)} /> Only titles I have watched</label>}
        {base === 'soundtracks' && <span className="text-xs text-muted">Ranks each film’s soundtrack (no music data is fetched; it is your opinion).</span>}
      </div>
      <div className="mb-4 flex gap-1.5" role="tablist">{([['tiers', 'Tier list'], ['pairs', 'Head-to-head'], ['order', 'Ranked order']] as const).map(([k, l]) => <Chip key={k} active={mode === k} onClick={() => setMode(k)}>{l}</Chip>)}</div>

      {ids.length < 2 ? <Empty title="Not enough items here yet">{watchedOnly ? 'Mark some films as watched, or untick “Only titles I have watched”.' : 'Choose another category.'}</Empty> : <>
        {mode === 'tiers' && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted">Drag items onto a tier, or tap an item and then tap a tier (works on phones).</p>
            {[...TIERS, 'unranked' as const].map((t) => (
              <div key={t} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), t); }}
                className="flex min-h-20 items-stretch overflow-hidden rounded-lg border border-line bg-raised">
                <button onClick={() => picked && move(picked, t)} aria-label={`Move to tier ${t}`} className="flex w-12 shrink-0 items-center justify-center text-lg font-bold text-black" style={{ background: TIER_COLOUR[t] }}>{t === 'unranked' ? '?' : t}</button>
                <div className="flex flex-1 flex-wrap items-start gap-1.5 p-1.5">{tiers.tiers[t].map((id) => byId.get(id) && <Tile key={id} item={byId.get(id)!} draggable selected={picked === id} onClick={() => setPicked(picked === id ? null : id)} />)}</div>
              </div>))}
            {picked && <p className="text-sm" role="status">Selected: <strong>{byId.get(picked)?.label}</strong>. Tap a tier letter to place it.</p>}
            <Btn variant="ghost" onClick={() => setState((s) => ({ ...s, tierList: emptyRanking(scope).tierList }))}>Reset tier list</Btn>
          </div>)}
        {mode === 'pairs' && (
          <div>
            <p className="mb-3 text-sm text-muted">Which do you prefer? {state.elo.history.filter((h) => h.winner !== 'skip').length} judged · confidence {(eloConfidence(ids, state.elo) * 100).toFixed(0)}% · up to {totalPairs} possible pairs</p>
            {pair ? (
              <div className="grid max-w-xl grid-cols-2 gap-4">
                {pair.map((id) => <button key={id} onClick={() => choose(id)} className="rounded-xl border border-line bg-raised p-2 text-left transition hover:border-accent"><Tile item={byId.get(id)!} size="lg" /><div className="mt-2 font-medium">{byId.get(id)!.label}</div><div className="text-xs text-muted">{byId.get(id)!.sublabel}</div></button>)}
                <div className="col-span-2 flex gap-2"><Btn onClick={() => choose('skip')}>Skip / can’t decide</Btn><Btn variant="ghost" onClick={() => setMode('order')}>See ranking</Btn></div>
              </div>) : <Empty title="Every pair has been judged" action={<Btn onClick={() => setMode('order')}>See ranking</Btn>} />}
            {state.elo.history.length > 0 && <Btn className="mt-4" variant="ghost" onClick={() => setState((s) => ({ ...s, elo: emptyRanking(scope).elo }))}>Reset head-to-head</Btn>}
          </div>)}
        {mode === 'order' && (
          <Card><p className="mb-2 text-xs text-muted">From head-to-head results (Elo-style score). Items with fewer than 3 comparisons are provisional.</p>
            <ol className="divide-y divide-line">{order.map((o, i) => <li key={o.id} className="flex items-center gap-3 py-1.5 text-sm"><span className="w-7 text-right font-display text-lg tabular-nums text-muted">{i + 1}</span><span className="flex-1">{byId.get(o.id)?.label}<span className="text-xs text-muted"> {byId.get(o.id)?.sublabel}</span></span><span className="tabular-nums text-xs text-muted">{o.games ? `${o.rating} · ${o.games} games` : 'unranked'}</span></li>)}</ol></Card>)}
      </>}
    </>
  );
}
