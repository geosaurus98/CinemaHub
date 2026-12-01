'use client';

import { useState } from 'react';
import { checkAnswer, type Question } from '@/lib/games';
import { Btn, Card, Chip, cx, Poster } from './ui';

/** Renders one question and reports the result once. Used by both the daily challenge and free play. */
export function QuestionView({ q, onDone, index, total }: { q: Question; onDone: (r: { correct: boolean; score: number }) => void; index?: number; total?: number }) {
  const [year, setYear] = useState(1990);
  const [order, setOrder] = useState<string[]>([]);
  const [result, setResult] = useState<{ correct: boolean; score: number; given: string } | null>(null);

  const finish = (given: string | number | string[]) => {
    if (result) return;
    const r = checkAnswer(q, given);
    setResult({ ...r, given: Array.isArray(given) ? given.join(',') : String(given) });
  };
  return (
    <Card className="max-w-xl space-y-4">
      {index != null && <div className="text-xs text-muted">Question {index + 1} of {total}</div>}
      <div><h2 className="font-display text-xl font-semibold">{q.prompt}</h2>{q.detail && <p className="mt-1 text-lg">{q.detail}</p>}</div>
      {q.poster && <div className="w-40 overflow-hidden rounded-lg"><div style={{ width: 160, height: 100, overflow: 'hidden' }}><div style={{ width: 480, marginLeft: -160, marginTop: -150 }}><Poster title={{ title: '', poster: q.poster, hue: 0, kind: 'movie', year: undefined }} /></div></div></div>}
      {q.options && <div className="grid gap-2" role="group" aria-label="Answers">{q.options.map((o) => (
        <button key={o} disabled={!!result} onClick={() => finish(o)} className={cx('rounded-lg border px-3 py-2 text-left text-sm transition-colors', !result && 'border-line bg-bg hover:border-accent', result && o === q.answer && 'border-good bg-good/15', result && o === result.given && o !== q.answer && 'border-bad bg-bad/10')}>{o}</button>))}</div>}
      {q.type === 'year' && (
        <div className="space-y-2"><div className="flex items-center gap-3"><input type="range" min={1920} max={2026} value={year} onChange={(e) => setYear(Number(e.target.value))} disabled={!!result} aria-label="Release year" className="flex-1 accent-[var(--accent)]" /><span className="w-14 text-right font-display text-2xl tabular-nums">{year}</span></div>
          {!result && <Btn variant="primary" onClick={() => finish(year)}>Lock in {year}</Btn>}</div>)}
      {q.type === 'order' && q.items && (
        <div className="space-y-2"><p className="text-xs text-muted">Tap films in order, oldest first.</p>
          <div className="flex flex-wrap gap-2">{q.items.map((it) => <Chip key={it.id} active={order.includes(it.id)} disabled={!!result} onClick={() => setOrder((o) => (o.includes(it.id) ? o.filter((x) => x !== it.id) : [...o, it.id]))}>{order.includes(it.id) ? `${order.indexOf(it.id) + 1}. ` : ''}{it.label}</Chip>)}</div>
          {!result && <Btn variant="primary" disabled={order.length !== q.items.length} onClick={() => finish(order)}>Check order</Btn>}</div>)}
      {result && (
        <div role="status" className={cx('rounded-lg p-3 text-sm', result.correct ? 'bg-good/15' : result.score > 0 ? 'bg-accent-soft' : 'bg-bad/10')}>
          <strong>{result.correct ? 'Correct!' : result.score > 0 ? `Close, ${Math.round(result.score * 100)}% credit.` : 'Not this time.'}</strong> {q.explanation}
          <div className="mt-2"><Btn variant="primary" onClick={() => onDone(result)}>Continue</Btn></div></div>)}
    </Card>
  );
}
