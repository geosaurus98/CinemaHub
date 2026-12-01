'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { QuestionView } from '@/components/GamePlayer';
import { useApp, useKv } from '@/components/Providers';
import { Btn, Card, Chip, Empty, PageHeader } from '@/components/ui';
import { emptyGameStats, GAME_INFO, makeQuestion, recordAnswer, type Difficulty, type GameStats, type GameType, type Question } from '@/lib/games';
import { seeded } from '@/lib/rng';

export default function PlayPage() {
  const { type } = useParams<{ type: string }>();
  const { catalog } = useApp();
  const [stats, setStats, loaded] = useKv<GameStats>('games:stats', emptyGameStats());
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [run, setRun] = useState(0);
  const [round, setRound] = useState(0);
  const [q, setQ] = useState<Question | null>(null);
  const game = type as GameType;
  if (!(game in GAME_INFO)) return <Empty title="Unknown game" action={<Link href="/games"><Btn>All games</Btn></Link>} />;
  if (!loaded) return null;

  const next = (d = difficulty, r = round + 1) => {
    for (let tries = 0; tries < 30; tries++) { const nq = makeQuestion(game, catalog, d, seeded(`${Date.now()}-${tries}-${r}`), String(Date.now())); if (nq) { setQ(nq); setRound(r); return; } }
    setQ(null); setRound(r);
  };
  const done = async (res: { correct: boolean; score: number }) => {
    const nextRun = res.correct ? run + 1 : 0;
    setRun(nextRun);
    await setStats((s) => recordAnswer(s, game, difficulty, res, nextRun));
    next(difficulty, round + 1);
  };
  return (
    <>
      <PageHeader title={GAME_INFO[game].label} sub={`${GAME_INFO[game].blurb} · current run ${run} · best ${stats.byGame[game]?.best ?? 0}`} actions={<Link href="/games"><Btn variant="ghost">All games</Btn></Link>} />
      <div className="mb-4 flex items-center gap-2"><span className="text-xs text-muted">Difficulty</span>{(['easy', 'medium', 'hard'] as const).map((d) => <Chip key={d} active={difficulty === d} onClick={() => { setDifficulty(d); if (q) next(d, round); }}>{d}</Chip>)}</div>
      {round === 0 ? <Btn variant="primary" onClick={() => next(difficulty, 1)}>Start</Btn>
        : q ? <QuestionView key={q.id + round} q={q} onDone={done} />
        : <Card className="max-w-xl">Could not build a question of this type from the current catalogue (it may need more titles or posters). <Link className="text-accent underline" href="/games">Choose another game</Link>.</Card>}
    </>
  );
}
