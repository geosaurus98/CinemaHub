'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Bars } from '@/components/charts';
import { useApp } from '@/components/Providers';
import { Btn, Card, Empty, PageHeader, Tabs } from '@/components/ui';
import { formatDate, formatMonth, formatRuntime, yearOf } from '@/lib/dates';
import { buildWrapped } from '@/lib/stats';

function Slide({ kicker, big, sub, tone = 0 }: { kicker: string; big: string; sub?: string; tone?: number }) {
  return (
    <div className="poster-art flex min-h-44 flex-col justify-end rounded-2xl p-5 text-white" style={{ ['--h' as string]: (tone * 47 + 30) % 360 }}>
      <div className="z-10 text-xs font-semibold uppercase tracking-widest opacity-80">{kicker}</div>
      <div className="z-10 font-display text-3xl font-bold leading-tight sm:text-4xl">{big}</div>
      {sub && <div className="z-10 mt-1 text-sm opacity-85">{sub}</div>}
    </div>
  );
}

export default function WrappedPage() {
  const { entries, catalog, progress, today } = useApp();
  const years = useMemo(() => {
    const ys = new Set<number>([yearOf(today)]);
    entries.forEach((e) => e.views.forEach((v) => v.date && ys.add(yearOf(v.date))));
    progress.forEach((p) => p.watchedAt && ys.add(yearOf(p.watchedAt)));
    return [...ys].sort((a, b) => b - a);
  }, [entries, progress, today]);
  const [year, setYear] = useState(years[0] ?? yearOf(today));
  const w = useMemo(() => buildWrapped(year, entries, catalog, progress, today), [year, entries, catalog, progress, today]);
  const s = w.stats;

  return (
    <>
      <PageHeader title={`Cinema Wrapped ${year}`} sub="Your year in film and television." actions={<><select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year" className="rounded-lg border border-line bg-raised px-2 py-1.5 text-sm">{years.map((y) => <option key={y}>{y}</option>)}</select><Btn onClick={() => window.print()}>Print / save PDF</Btn></>} />
      <Tabs current="/stats/wrapped" tabs={[{ href: '/stats', label: 'Overview' }, { href: '/stats/wrapped', label: 'Wrapped' }]} />
      {!w.hasData ? <Empty title={`Nothing logged with a date in ${year}`} action={<Link href="/stats"><Btn>Back to statistics</Btn></Link>}>Wrapped uses viewings that have a watched date. Add dates on film pages, or pick another year.</Empty> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Slide tone={1} kicker="You watched" big={`${s.films} film${s.films === 1 ? '' : 's'}`} sub={`${s.viewings} viewings${s.episodes ? ` and ${s.episodes} episodes` : ''}`} />
            <Slide tone={2} kicker="Time in the dark" big={`${s.hours} hours`} sub={`That’s ${(s.hours / 24).toFixed(1)} full days${s.unknownRuntime ? ` (${s.unknownRuntime} viewings lack a runtime)` : ''}`} />
            {w.topGenre && <Slide tone={3} kicker="Top genre" big={w.topGenre} sub={`${s.genres[0]!.count} films`} />}
            {w.topDecade && <Slide tone={4} kicker="Favourite era" big={w.topDecade} sub={w.oldest ? `Oldest: ${w.oldest.title} (${w.oldest.year})` : undefined} />}
            {w.topDirector && <Slide tone={5} kicker="Most-watched director" big={w.topDirector} sub={`${s.directors[0]!.count} films`} />}
            {w.topActor && <Slide tone={6} kicker="Most-seen actor" big={w.topActor} sub={`${s.actors[0]!.count} films`} />}
            {w.busiestMonth && <Slide tone={7} kicker="Busiest month" big={formatMonth(w.busiestMonth.month)} sub={`${w.busiestMonth.films} films`} />}
            {s.streak.longest > 1 && <Slide tone={8} kicker="Longest streak" big={`${s.streak.longest} days`} sub={s.streak.longestEnd ? `ending ${formatDate(s.streak.longestEnd)}` : undefined} />}
            {w.countries > 0 && <Slide tone={9} kicker="Around the world" big={`${w.countries} countr${w.countries === 1 ? 'y' : 'ies'}`} />}
            {s.averageRating != null && <Slide tone={10} kicker="Average rating you gave" big={`${s.averageRating} / 10`} sub={`${s.ratedCount} rated`} />}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card><h2 className="mb-2 font-display text-lg font-semibold">Your top rated</h2>{w.highestRated.length ? <ol className="space-y-1 text-sm">{w.highestRated.map((h, i) => <li key={h.title} className="flex justify-between"><span>{i + 1}. {h.title}</span><span className="tabular-nums text-muted">{h.rating}</span></li>)}</ol> : <p className="text-sm text-muted">Rate films to see your favourites.</p>}</Card>
            <Card><h2 className="mb-2 font-display text-lg font-semibold">Highlights</h2><ul className="space-y-1 text-sm">
              {w.firstFilm && <li>First of the year: <strong>{w.firstFilm.title}</strong> ({formatDate(w.firstFilm.date)})</li>}{w.lastFilm && <li>Most recent: <strong>{w.lastFilm.title}</strong> ({formatDate(w.lastFilm.date)})</li>}
              {w.longest && <li>Longest: <strong>{w.longest.title}</strong> ({formatRuntime(w.longest.minutes)})</li>}{w.shortest && <li>Shortest: <strong>{w.shortest.title}</strong> ({formatRuntime(w.shortest.minutes)})</li>}
              <li>First-time watches: <strong>{w.newToYou}</strong>; rewatches: <strong>{s.rewatches}</strong></li></ul></Card>
            <Card className="lg:col-span-2"><h2 className="mb-2 font-display text-lg font-semibold">Month by month</h2><Bars data={s.monthly.map((m) => ({ name: m.month.slice(5), Films: m.films }))} x="name" y="Films" label="Films per month" /></Card>
          </div>
        </>)}
    </>
  );
}
