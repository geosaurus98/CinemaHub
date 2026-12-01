'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '@/components/Providers';
import { Badge, Btn, Card, Chip, DemoNotice, Empty, PageHeader, Poster, Stat, TitleCard, cx, titleHref } from '@/components/ui';
import { primaryRating, ratingOutOf10 } from '@/lib/catalog';
import { continueWatching, highestRatedUnwatched, moveCard, newOnServices, nextAnniversaries, onThisDay, toggleCard, upcomingEpisodes } from '@/lib/dashboard';
import { formatDate, formatHours } from '@/lib/dates';
import { dailyTrivia } from '@/lib/games';
import { recommend } from '@/lib/recommend';
import { computeStats, milestones } from '@/lib/stats';
import type { DashboardCardId, Title } from '@/lib/types';

interface RemoteHit { id: string; kind: 'movie' | 'tv'; title: string; year?: number; poster?: string; date?: string }
const CARD_TITLES: Record<DashboardCardId, string> = {
  trending: 'Trending', recommended: 'Recommended for you', recent: 'Recently watched', continue: 'Continue watching', upcoming: 'Upcoming releases',
  recentWatchlist: 'Recently added to your watchlist', topUnwatched: 'Highest-rated films you have not seen', newStreaming: 'New on your streaming services',
  leaving: 'Leaving your services soon', stats: 'Your viewing', onThisDay: 'On this day in cinema', trivia: 'Daily trivia', milestones: 'Milestones',
};

function Row({ titles, footer }: { titles: Title[]; footer?: (t: Title) => ReactNode }) {
  return <div className="scroll-x">{titles.map((t) => <div key={t.id} className="w-32 sm:w-36"><TitleCard title={t} footer={footer?.(t)} /></div>)}</div>;
}

function RemoteRow({ hits }: { hits: RemoteHit[] }) {
  return (
    <div className="scroll-x">
      {hits.slice(0, 14).map((h) => (
        <Link key={h.id} href={`/${h.kind === 'tv' ? 'tv' : 'movies'}/${encodeURIComponent(h.id)}`} className="w-32 sm:w-36">
          <Poster title={{ title: h.title, poster: h.poster, hue: h.id.length * 47 % 360, year: h.year, kind: h.kind }} />
          <div className="mt-1.5 line-clamp-2 text-sm font-medium leading-tight">{h.title}</div><div className="text-xs text-muted">{h.date ? formatDate(h.date) : h.year}</div>
        </Link>
      ))}
    </div>
  );
}

function useRemote(path: string, enabled: boolean) {
  const [state, setState] = useState<{ hits: RemoteHit[]; configured: boolean } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch(path).then((r) => r.json()).then((j: { data?: RemoteHit[]; configured?: boolean }) => alive && setState({ hits: j.data ?? [], configured: j.configured !== false })).catch(() => alive && setState({ hits: [], configured: false }));
    return () => { alive = false; };
  }, [path, enabled]);
  return state;
}

export default function Home() {
  const { catalog, entries, progress, feedback, settings, actions, today, availability, providers } = useApp();
  const [editing, setEditing] = useState(false);
  const live = !!providers?.configured.tmdb;
  const trendingRemote = useRemote('/api/trending', live);
  const upcomingRemote = useRemote('/api/upcoming', live);

  const stats = useMemo(() => computeStats(entries, catalog, progress, {}, today), [entries, catalog, progress, today]);
  const recs = useMemo(() => recommend(entries, catalog, { limit: 10, settings, feedback }), [entries, catalog, settings, feedback]);
  const trivia = useMemo(() => dailyTrivia(catalog, today), [catalog, today]);
  const [answer, setAnswer] = useState<string | null>(null);

  const recentViews = useMemo(() => entries.filter((e) => e.views.some((v) => v.date)).map((e) => ({ e, d: e.views.map((v) => v.date).filter(Boolean).sort().at(-1)! })).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 12).map((x) => catalog.get(x.e.titleId)).filter((t): t is Title => !!t), [entries, catalog]);
  const cont = useMemo(() => continueWatching(catalog, entries, progress, today), [catalog, entries, progress, today]);
  const upcomingEps = useMemo(() => upcomingEpisodes(catalog, entries, progress, today), [catalog, entries, progress, today]);
  const wl = useMemo(() => entries.filter((e) => e.lists.includes('want')).sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 12).map((e) => catalog.get(e.titleId)).filter((t): t is Title => !!t), [entries, catalog]);
  const topUnwatched = useMemo(() => highestRatedUnwatched(catalog, entries), [catalog, entries]);
  const popular = useMemo(() => [...catalog.titles].filter((t) => primaryRating(t)).sort((a, b) => ratingOutOf10(primaryRating(b)!) - ratingOutOf10(primaryRating(a)!)).slice(0, 12), [catalog]);
  const otd = useMemo(() => onThisDay(catalog, today), [catalog, today]);
  const anniv = useMemo(() => nextAnniversaries(catalog, today), [catalog, today]);
  const newStreaming = useMemo(() => newOnServices(availability, settings.services, new Date(Date.now() - 14 * 864e5).toISOString()), [availability, settings.services]);
  const ms = useMemo(() => milestones(stats), [stats]);

  const render = (id: DashboardCardId): ReactNode => {
    switch (id) {
      case 'trending':
        if (live) return trendingRemote?.hits.length ? <RemoteRow hits={trendingRemote.hits} /> : <p className="text-sm text-muted">Loading trending titles from TMDB…</p>;
        return <><Row titles={popular} /><p className="mt-1 text-xs text-muted">Live trending needs TMDB. Showing the highest-scored titles in the demo set instead.</p></>;
      case 'recommended':
        return recs.length ? <div className="scroll-x">{recs.map((r) => (
          <div key={r.title.id} className="w-40 sm:w-44">
            <TitleCard title={r.title} footer={<><p className="mt-1 line-clamp-3 text-xs text-muted">{r.explanation}</p><div className="mt-1 flex gap-1"><Chip onClick={() => actions.feedback(r.title.id, 'not_interested')}>Not for me</Chip><Chip onClick={() => actions.setList(r.title.id, 'want', true)}>+ Watchlist</Chip></div></>} />
          </div>))}</div> : <Empty title="No recommendations yet">Rate a few films or load sample data to see explainable picks.</Empty>;
      case 'recent':
        return recentViews.length ? <Row titles={recentViews} /> : <Empty title="Nothing logged with a date yet" action={<Link href="/library"><Btn>Open library</Btn></Link>}>Log a viewing from any film page.</Empty>;
      case 'continue':
        return cont.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{cont.map((c) => (
          <Card key={c.title.id} className="flex gap-3"><div className="w-16 shrink-0"><Poster title={c.title} /></div><div className="min-w-0 flex-1"><Link href={titleHref(c.title)} className="font-medium hover:underline">{c.title.title.replace(/\s*\(fictional.*\)/, '')}</Link>
            <p className="text-xs text-muted">Next: S{c.next.season}E{c.next.number} · {c.next.title}</p><div className="mt-2 h-1.5 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${c.percent}%` }} /></div><p className="mt-1 text-xs text-muted">{c.percent}% of aired episodes</p>
            <Btn className="mt-2" onClick={() => actions.markEpisodes(c.title, [c.next], true)}>Mark watched</Btn></div></Card>))}</div> : <Empty title="No series in progress">Mark an episode watched on a TV page to track it here.</Empty>;
      case 'upcoming': {
        const hits = upcomingRemote?.hits ?? [];
        return (
          <div className="space-y-3">
            {upcomingEps.length > 0 && <ul className="divide-y divide-line rounded-xl border border-line bg-raised">{upcomingEps.slice(0, 6).map(({ title, episode }) => <li key={title.id + episode.number + episode.season} className="flex items-center justify-between gap-3 px-4 py-2 text-sm"><Link href={titleHref(title)} className="truncate hover:underline">{title.title.replace(/\s*\(fictional.*\)/, '')} · S{episode.season}E{episode.number}</Link><span className="shrink-0 text-xs text-muted">{formatDate(episode.airDate)}</span></li>)}</ul>}
            {live && hits.length > 0 && <RemoteRow hits={hits} />}
            {!upcomingEps.length && !(live && hits.length) && <Empty title="No upcoming releases to show">{live ? 'Nothing announced for your region.' : 'Upcoming films need TMDB. Upcoming episodes of series you follow appear here automatically.'}</Empty>}
          </div>);
      }
      case 'recentWatchlist': return wl.length ? <Row titles={wl} /> : <Empty title="Your watchlist is empty">Add films with the “Want to watch” button.</Empty>;
      case 'topUnwatched': return <Row titles={topUnwatched} />;
      case 'newStreaming':
        return !settings.services.length ? <Empty title="Choose your streaming services" action={<Link href="/settings#services"><Btn>Select services</Btn></Link>}>Availability for New Zealand is shown only where a provider supplies it.</Empty>
          : newStreaming.length ? <ul className="text-sm">{newStreaming.map((n) => <li key={n.titleId + n.service}>{catalog.get(n.titleId)?.title ?? n.titleId} · {n.service}</li>)}</ul>
          : <Empty title="No recent availability changes recorded">{live ? 'Open a title to refresh its availability.' : 'No availability provider is connected, so nothing is claimed.'}</Empty>;
      case 'leaving': return <Empty title="Not available">Expiry dates for leaving titles are not published by the supported providers, so CinemaHub does not guess them.</Empty>;
      case 'stats':
        return <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="Films watched" value={stats.films} sub={`${stats.viewings} viewings`} /><Stat label="Episodes" value={stats.episodes} /><Stat label="Hours" value={formatHours(stats.minutes).replace(' h', '')} sub="films + episodes" /><Stat label="Avg rating" value={stats.averageRating ?? '—'} sub={`${stats.ratedCount} rated`} /></div>;
      case 'onThisDay':
        return otd.length ? <ul className="space-y-1 text-sm">{otd.map((o) => <li key={o.title.id}><Link href={titleHref(o.title)} className="font-medium hover:underline">{o.title.title}</Link> <span className="text-muted">was released {o.yearsAgo} years ago today ({o.date.slice(0, 4)})</span></li>)}</ul>
          : anniv.length ? <div><p className="mb-2 text-sm text-muted">No recorded release dates match today. Coming up:</p><ul className="space-y-1 text-sm">{anniv.map((o) => <li key={o.title.id}><Link href={titleHref(o.title)} className="font-medium hover:underline">{o.title.title}</Link> <span className="text-muted">turns {o.yearsAgo} in {o.inDays} day{o.inDays === 1 ? '' : 's'} ({formatDate(o.date, { day: 'numeric', month: 'long' })})</span></li>)}</ul></div>
          : <Empty title="No dated releases in the catalogue" />;
      case 'trivia':
        return trivia ? (
          <Card><p className="font-medium">{trivia.prompt}</p>{trivia.detail && <p className="mt-1 text-sm text-muted">{trivia.detail}</p>}
            {trivia.options ? <div className="mt-3 flex flex-wrap gap-2">{trivia.options.map((o) => <Chip key={o} active={answer === o} onClick={() => setAnswer(o)} disabled={answer !== null} className={cx(answer && o === trivia.answer && 'ring-2 ring-[var(--good)]')}>{o}</Chip>)}</div>
              : <p className="mt-2 text-sm text-muted">This one is a year question: <Link className="text-accent underline" href="/games/daily">play today’s challenge</Link>.</p>}
            {answer && <p className="mt-3 text-sm" role="status">{answer === trivia.answer ? '✅ Correct! ' : '❌ Not quite. '}{trivia.explanation}</p>}
            <Link href="/games/daily" className="mt-3 block text-xs text-accent hover:underline">Play the full daily challenge →</Link></Card>) : <Empty title="Trivia needs a larger catalogue" />;
      case 'milestones':
        return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{ms.map((m) => <Card key={m.id}><div className="flex items-center justify-between text-sm"><span>{m.label}</span>{m.achieved && <Badge tone="good">Done</Badge>}</div><div className="mt-2 h-1.5 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${(m.progress / m.target) * 100}%` }} /></div><p className="mt-1 text-xs text-muted">{m.progress} / {m.target}</p></Card>)}</div>;
    }
  };

  const layout = settings.dashboard;
  return (
    <>
      <PageHeader title="Home" sub={`${formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · Pacific/Auckland`}
        actions={<><Link href="/discover/watch"><Btn variant="primary">What should I watch?</Btn></Link><Btn onClick={() => setEditing((e) => !e)} aria-pressed={editing}>{editing ? 'Done' : 'Customise'}</Btn></>} />
      <DemoNotice />
      {entries.length === 0 && (
        <Card className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-display text-lg font-semibold">Welcome to CinemaHub</p><p className="text-sm text-muted">Import your existing collection, or load clearly-labelled sample viewing history to explore the dashboard, statistics and recommendations.</p></div>
          <div className="flex shrink-0 gap-2"><Link href="/settings#import"><Btn variant="primary">Import my movies</Btn></Link><Btn onClick={() => actions.loadSample()}>Load sample data</Btn></div>
        </Card>)}
      {editing && <Card className="mb-6"><p className="mb-2 text-sm text-muted">Reorder cards or hide them. Your layout is saved on this device.</p>
        <ul className="grid gap-1 sm:grid-cols-2">{layout.map((c, i) => <li key={c.id} className="flex items-center gap-2 rounded-lg border border-line bg-bg px-2 py-1 text-sm">
          <input type="checkbox" checked={c.enabled} aria-label={`Show ${CARD_TITLES[c.id]}`} onChange={() => actions.saveSettings({ dashboard: toggleCard(layout, c.id) })} />
          <span className="flex-1">{CARD_TITLES[c.id]}</span>
          <Btn variant="ghost" disabled={i === 0} aria-label={`Move ${CARD_TITLES[c.id]} up`} onClick={() => actions.saveSettings({ dashboard: moveCard(layout, c.id, -1) })}>↑</Btn>
          <Btn variant="ghost" disabled={i === layout.length - 1} aria-label={`Move ${CARD_TITLES[c.id]} down`} onClick={() => actions.saveSettings({ dashboard: moveCard(layout, c.id, 1) })}>↓</Btn></li>)}</ul></Card>}
      {layout.filter((c) => c.enabled).map((c) => (
        <section key={c.id} className="mb-8" aria-labelledby={`card-${c.id}`}>
          <h2 id={`card-${c.id}`} className="mb-3 font-display text-xl font-semibold tracking-tight">{CARD_TITLES[c.id]}{c.id === 'trending' && !live && <span className="ml-2 align-middle"><Badge tone="muted">demo set</Badge></span>}</h2>
          {render(c.id)}
        </section>))}
      {layout.every((c) => !c.enabled) && <Empty title="All cards are hidden" action={<Btn onClick={() => setEditing(true)}>Customise</Btn>} />}
    </>
  );
}
