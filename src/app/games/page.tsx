'use client';

import Link from 'next/link';
import { useApp, useKv } from '@/components/Providers';
import { Card, PageHeader, Section, Stat, Badge } from '@/components/ui';
import { emptyGameStats, GAME_INFO, liveStreak, type GameStats, type GameType } from '@/lib/games';

export default function GamesPage() {
  const { today, catalog } = useApp();
  const [stats] = useKv<GameStats>('games:stats', emptyGameStats());
  const doneToday = stats.dailyResults[today];
  const hasPosters = catalog.titles.some((t) => t.poster);
  return (
    <>
      <PageHeader title="Games" sub="Cinema quizzes built from the same catalogue: no film clips, scripts or unlicensed imagery." />
      <Link href="/games/daily" className="mb-6 block"><Card className="flex flex-wrap items-center justify-between gap-3 border-accent hover:bg-sunken"><div><div className="font-display text-xl font-semibold">Daily challenge</div><div className="text-sm text-muted">Five questions, the same for everyone today ({today}).</div></div>
        <div className="text-right text-sm">{doneToday ? <Badge tone="good">Done: {doneToday.score}/{doneToday.of}</Badge> : <Badge tone="accent">Play now</Badge>}<div className="mt-1 text-xs text-muted">🔥 {liveStreak(stats, today)} day streak · best {stats.streak.best}</div></div></Card></Link>
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="Questions played" value={stats.played} /><Stat label="Accuracy" value={stats.played ? `${Math.round((stats.correct / stats.played) * 100)}%` : '—'} /><Stat label="Points" value={Math.round(stats.points)} /><Stat label="Best run" value={stats.personalBests.runStreak} sub="correct in a row" /></div>
      <Section title="Free play" id="play" hint="Choose a difficulty on the next screen.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{(Object.keys(GAME_INFO) as GameType[]).map((g) => {
          const locked = g === 'poster' && !hasPosters; const gs = stats.byGame[g];
          return locked ? <Card key={g} className="opacity-60"><div className="font-medium">{GAME_INFO[g].label}</div><p className="text-xs text-muted">{GAME_INFO[g].blurb} Poster artwork is only used when a licensed provider (TMDB) supplies it, so this unlocks once TMDB is connected.</p></Card>
            : <Link key={g} href={`/games/play/${g}`}><Card className="h-full hover:bg-sunken"><div className="font-medium">{GAME_INFO[g].label}</div><p className="text-xs text-muted">{GAME_INFO[g].blurb}</p>{gs && <p className="mt-2 text-xs">{gs.correct}/{gs.played} correct · best run {gs.best}</p>}</Card></Link>; })}</div></Section>
      <p className="text-xs text-muted">Higher-or-lower compares scores from a single provider only. Demo scores are illustrative.</p>
    </>
  );
}
