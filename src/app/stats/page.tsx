'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Bars, Trend } from '@/components/charts';
import { useApp } from '@/components/Providers';
import { Btn, Card, Empty, PageHeader, Section, Stat, Tabs } from '@/components/ui';
import { formatHours, formatMonth, yearOf } from '@/lib/dates';
import { suggestedChallenges } from '@/lib/graph';
import { regionName } from '@/lib/catalog';
import { comparePeriods, computeStats, monthPeriod, yearPeriod, type Period } from '@/lib/stats';
import { isWatched } from '@/lib/library';

type Scope = { kind: 'all' } | { kind: 'year'; year: number } | { kind: 'month'; month: string };
const toPeriod = (s: Scope): Period => (s.kind === 'all' ? {} : s.kind === 'year' ? yearPeriod(s.year) : monthPeriod(s.month));
const scopeLabel = (s: Scope) => (s.kind === 'all' ? 'All time' : s.kind === 'year' ? String(s.year) : formatMonth(s.month));

function ScopePicker({ value, onChange, years, months, label }: { value: Scope; onChange: (s: Scope) => void; years: number[]; months: string[]; label: string }) {
  const v = value.kind === 'all' ? 'all' : value.kind === 'year' ? `y:${value.year}` : `m:${value.month}`;
  return <label className="flex items-center gap-2 text-sm"><span className="text-xs text-muted">{label}</span>
    <select value={v} onChange={(e) => { const [k, x] = e.target.value.split(':'); onChange(k === 'all' ? { kind: 'all' } : k === 'y' ? { kind: 'year', year: Number(x) } : { kind: 'month', month: x! }); }} className="rounded-lg border border-line bg-raised px-2 py-1">
      <option value="all">All time</option>{years.map((y) => <option key={y} value={`y:${y}`}>{y}</option>)}{months.map((m) => <option key={m} value={`m:${m}`}>{formatMonth(m)}</option>)}</select></label>;
}

export default function StatsPage() {
  const { entries, catalog, progress, today } = useApp();
  const [scope, setScope] = useState<Scope>({ kind: 'all' });
  const [cmp, setCmp] = useState<Scope | null>(null);
  const all = useMemo(() => computeStats(entries, catalog, progress, {}, today), [entries, catalog, progress, today]);
  const s = useMemo(() => computeStats(entries, catalog, progress, toPeriod(scope), today), [entries, catalog, progress, scope, today]);
  const c = useMemo(() => (cmp ? computeStats(entries, catalog, progress, toPeriod(cmp), today) : null), [cmp, entries, catalog, progress, today]);
  const years = useMemo(() => [...new Set(all.monthly.map((m) => yearOf(`${m.month}-01`)))].sort((a, b) => b - a), [all]);
  const months = useMemo(() => all.monthly.map((m) => m.month).reverse(), [all]);
  const challenges = useMemo(() => suggestedChallenges(catalog, entries, 6), [catalog, entries]);
  const list = (arr: { key: string; count: number }[], n = 10) => arr.slice(0, n).map((x) => ({ name: x.key, count: x.count }));
  const wl = all.watchlistGrowth;
  const unwatched = entries.filter((e) => e.lists.includes('want') && !isWatched(e)).length;

  if (!entries.length) return <><PageHeader title="Statistics" /><Empty title="No viewing data yet" action={<Link href="/settings#import"><Btn variant="primary">Import my collection</Btn></Link>}>Log viewings, import your collection, or load sample data from Home.</Empty></>;
  return (
    <>
      <PageHeader title="Statistics" sub="Computed on this device from your own data." actions={<><ScopePicker label="Period" value={scope} onChange={setScope} years={years} months={months} /><Link href="/stats/wrapped"><Btn variant="primary">Cinema Wrapped</Btn></Link></>} />
      <Tabs current="/stats" tabs={[{ href: '/stats', label: 'Overview' }, { href: '/stats/wrapped', label: 'Wrapped' }]} />
      {scope.kind !== 'all' && s.undatedExcluded > 0 && <p className="mb-4 rounded-lg bg-accent-soft px-3 py-2 text-xs">{s.undatedExcluded} undated viewing{s.undatedExcluded === 1 ? ' is' : 's are'} not included in {scopeLabel(scope)} because they have no watched date (common for imported “watched” flags). Add dates on each film page to include them.</p>}
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Stat label="Films watched" value={s.films} sub={`${s.viewings} viewings`} /><Stat label="Episodes" value={s.episodes} />
        <Stat label="Viewing time" value={formatHours(s.minutes)} sub={s.unknownRuntime ? `${s.unknownRuntime} viewings lack a runtime` : undefined} />
        <Stat label="Average rating" value={s.averageRating ?? '—'} sub={`${s.ratedCount} rated`} /><Stat label="Rewatch rate" value={`${s.rewatchRate}%`} sub={`${s.rewatches} rewatches`} />
        <Stat label="Streak" value={`${s.streak.longest} d`} sub={s.streak.current ? `${s.streak.current} day streak now` : 'longest run of days'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Viewing trend" id="trend"><Card><Trend data={s.monthly.map((m) => ({ month: m.month, Films: m.films }))} x="month" y="Films" label="Films watched per month" /></Card></Section>
        <Section title="Watchlist growth" id="growth"><Card><Trend data={wl.map((m) => ({ month: m.month, Titles: m.total }))} x="month" y="Titles" label="Library size over time" />{wl.length > 0 && <p className="mt-1 text-xs text-muted">{unwatched} on your want-to-watch list right now.</p>}</Card></Section>
        <Section title="Genres" id="genres"><Card><Bars horizontal data={list(s.genres, 10)} x="name" y="count" label="Films by genre" /></Card></Section>
        <Section title="Release decades" id="decades"><Card><Bars data={s.decades.map((d) => ({ name: d.key, count: d.count }))} x="name" y="count" label="Films by release decade" /></Card></Section>
        <Section title="Your rating distribution" id="ratings"><Card><Bars data={s.ratingDistribution.filter((r) => r.rating >= 1).map((r) => ({ name: `${r.rating}`, count: r.count }))} x="name" y="count" label="Personal ratings" /></Card></Section>
        <Section title="Countries represented" id="countries"><Card><Bars horizontal data={list(s.countries.map((c) => ({ ...c, key: regionName(c.key) })), 10)} x="name" y="count" label="Films by country" /><p className="mt-1 text-xs text-muted">{s.countries.length} countries.</p></Card></Section>
        <Section title="Favourite directors" id="directors" hint="By number of films watched; average rating shown where you have rated them."><Card><ol className="space-y-1 text-sm">{s.directors.slice(0, 8).map((d) => <li key={d.key} className="flex justify-between"><span>{d.key}</span><span className="tabular-nums text-muted">{d.count} films{d.avgRating != null ? ` · avg ${d.avgRating}` : ''}</span></li>)}</ol></Card></Section>
        <Section title="Favourite actors" id="actors"><Card><ol className="space-y-1 text-sm">{s.actors.slice(0, 8).map((d) => <li key={d.key} className="flex justify-between"><span>{d.key}</span><span className="tabular-nums text-muted">{d.count} films{d.avgRating != null ? ` · avg ${d.avgRating}` : ''}</span></li>)}</ol></Card></Section>
        <Section title="Streaming services used" id="services" hint="Only viewings where you recorded a service."><Card>{s.services.length ? <Bars horizontal data={list(s.services, 8)} x="name" y="count" /> : <p className="text-sm text-muted">No service recorded on any viewing yet. Choose one when you log a film.</p>}</Card></Section>
        <Section title="Most rewatched" id="rewatch"><Card>{s.mostRewatched.length ? <ul className="space-y-1 text-sm">{s.mostRewatched.map((m) => <li key={m.titleId} className="flex justify-between"><Link className="hover:underline" href={`/movies/${encodeURIComponent(m.titleId)}`}>{m.title}</Link><span className="text-muted">{m.count}×</span></li>)}</ul> : <p className="text-sm text-muted">No rewatches recorded.</p>}</Card></Section>
      </div>

      <Section title="Filmography completion" id="completion" hint="Directors with three or more films in the catalogue.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{challenges.map((ch) => (
          <Link key={ch.id} href={`/people/${encodeURIComponent(ch.personId)}`} className="rounded-xl border border-line bg-raised p-4 hover:bg-sunken"><div className="flex justify-between text-sm"><span className="font-medium">{ch.name}</span><span className="tabular-nums text-muted">{ch.watched}/{ch.total}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${ch.percent}%` }} /></div></Link>))}</div>
      </Section>

      <Section title="Compare periods" id="compare" action={cmp ? <Btn variant="ghost" onClick={() => setCmp(null)}>Clear</Btn> : undefined}>
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-4"><ScopePicker label="Period A" value={scope} onChange={setScope} years={years} months={months} /><ScopePicker label="Period B" value={cmp ?? { kind: 'all' }} onChange={setCmp} years={years} months={months} /></div>
          {c ? <table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted"><th className="py-1">Metric</th><th>{scopeLabel(scope)}</th><th>{scopeLabel(cmp!)}</th><th>Change</th></tr></thead>
            <tbody>{comparePeriods(s, c).map((r) => <tr key={r.metric} className="border-t border-line"><td className="py-1.5">{r.metric}</td><td className="tabular-nums">{r.a ?? '—'}</td><td className="tabular-nums">{r.b ?? '—'}</td><td className={`tabular-nums ${r.delta == null ? 'text-muted' : r.delta > 0 ? 'text-good' : r.delta < 0 ? 'text-bad' : 'text-muted'}`}>{r.delta == null ? '—' : `${r.delta > 0 ? '+' : ''}${r.delta}`}</td></tr>)}</tbody></table>
            : <p className="text-sm text-muted">Pick a second period to compare against the one selected above.</p>}
        </Card>
      </Section>
    </>
  );
}
