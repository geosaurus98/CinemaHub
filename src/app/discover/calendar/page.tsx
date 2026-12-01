'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { DiscoverTabs } from '@/components/DiscoverTabs';
import { useApp } from '@/components/Providers';
import { Badge, Card, Empty, PageHeader, Section, titleHref } from '@/components/ui';
import { upcomingEpisodes } from '@/lib/dashboard';
import { formatDate } from '@/lib/dates';

interface Upcoming { id: string; title: string; date?: string }
type Item = { date: string; label: string; sub: string; href: string; kind: 'episode' | 'film' };

export default function CalendarPage() {
  const { catalog, entries, progress, today, providers } = useApp();
  const [films, setFilms] = useState<Upcoming[]>([]);
  const live = !!providers?.configured.tmdb;
  useEffect(() => { if (live) fetch('/api/upcoming').then((r) => r.json()).then((j: { data?: Upcoming[] }) => setFilms(j.data ?? [])).catch(() => {}); }, [live]);

  const items = useMemo(() => {
    const eps: Item[] = upcomingEpisodes(catalog, entries, progress, today, 365).map(({ title, episode }) => ({ date: episode.airDate!, label: `${title.title.replace(/\s*\(fictional.*\)/, '')} · S${episode.season}E${episode.number}`, sub: episode.title, href: titleHref(title), kind: 'episode' }));
    const fl: Item[] = films.filter((f) => f.date && f.date >= today).map((f) => ({ date: f.date!, label: f.title, sub: 'Film release (NZ region where available)', href: `/movies/${encodeURIComponent(f.id)}`, kind: 'film' }));
    const byDate = new Map<string, Item[]>();
    [...eps, ...fl].sort((a, b) => a.date.localeCompare(b.date)).forEach((i) => byDate.set(i.date, [...(byDate.get(i.date) ?? []), i]));
    return [...byDate.entries()];
  }, [catalog, entries, progress, films, today]);

  return (
    <>
      <PageHeader title="Release calendar" sub="Upcoming episodes of series you follow, plus announced films when TMDB is connected." />
      <DiscoverTabs />
      {!live && <p className="mb-4 rounded-lg bg-accent-soft px-3 py-2 text-xs">Upcoming film releases need a TMDB key; only episodes of tracked series are shown. Dates are shown in Pacific/Auckland.</p>}
      {items.length ? <Section title="Coming up" id="soon">
        <div className="space-y-4">{items.map(([date, list]) => (
          <div key={date} className="grid gap-2 sm:grid-cols-[9rem_1fr]"><div className="text-sm font-medium">{formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
            <div className="space-y-1.5">{list.map((i) => <Link key={i.href + i.label} href={i.href}><Card className="flex items-center justify-between gap-2 py-2.5 hover:bg-sunken"><div><div className="text-sm font-medium">{i.label}</div><div className="text-xs text-muted">{i.sub}</div></div><Badge tone={i.kind === 'film' ? 'accent' : 'muted'}>{i.kind}</Badge></Card></Link>)}</div></div>))}</div></Section>
        : <Empty title="Nothing upcoming">Start a series (mark an episode watched, or add it to your watchlist) and its future episodes will appear here.</Empty>}
    </>
  );
}
