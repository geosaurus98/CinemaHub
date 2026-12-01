'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { QuestionView } from '@/components/GamePlayer';
import { useApp, useKv } from '@/components/Providers';
import { Btn, Card, PageHeader } from '@/components/ui';
import { dailyQuestions, emptyGameStats, liveStreak, recordAnswer, recordDaily, type GameStats } from '@/lib/games';

export default function DailyPage() {
  const { catalog, today } = useApp();
  const [stats, setStats, loaded] = useKv<GameStats>('games:stats', emptyGameStats());
  const qs = useMemo(() => dailyQuestions(catalog, today, 5), [catalog, today]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  if (!loaded) return null;
  const done = stats.dailyResults[today];

  const finishQ = async (r: { correct: boolean; score: number }) => {
    const q = qs[i]!;
    const next = score + r.score;
    await setStats((s) => recordAnswer(s, q.type, 'medium', r));
    setScore(next);
    if (i + 1 >= qs.length) await setStats((s) => recordDaily(s, today, Math.round(next * 100) / 100, qs.length));
    setI(i + 1);
  };
  return (
    <>
      <PageHeader title="Daily challenge" sub={`${today} · same questions for everyone · 🔥 ${liveStreak(stats, today)} day streak (best ${stats.streak.best})`} />
      {done && i === 0 ? <Card className="max-w-xl"><p className="font-display text-xl font-semibold">You’ve completed today’s challenge: {done.score}/{done.of}</p><p className="mt-1 text-sm text-muted">Personal best: {stats.personalBests.dailyScore}/{qs.length}. Come back tomorrow (Pacific/Auckland time) for a new set.</p><Link href="/games"><Btn className="mt-3">Back to games</Btn></Link></Card>
        : qs.length === 0 ? <Card>The catalogue is too small for daily questions.</Card>
        : i < qs.length ? <QuestionView key={qs[i]!.id} q={qs[i]!} index={i} total={qs.length} onDone={finishQ} />
        : <Card className="max-w-xl"><p className="font-display text-2xl font-semibold">Today: {Math.round(score * 10) / 10} / {qs.length}</p><p className="mt-1 text-sm text-muted">Streak: {stats.streak.current} day{stats.streak.current === 1 ? '' : 's'} · personal best {stats.personalBests.dailyScore}</p><Link href="/games"><Btn className="mt-3" variant="primary">Back to games</Btn></Link></Card>}
    </>
  );
}
