'use client';

import { useMemo, useState } from 'react';
import { DiscoverTabs } from '@/components/DiscoverTabs';
import { useApp } from '@/components/Providers';
import { Btn, Card, Chip, Empty, PageHeader, Section, TitleCard } from '@/components/ui';
import { buildProfile, recommend } from '@/lib/recommend';

export default function ForYouPage() {
  const { catalog, entries, feedback, settings, actions } = useApp();
  const [rewatch, setRewatch] = useState(settings.prefs.allowRewatches);
  const [kind, setKind] = useState<'any' | 'movie' | 'tv'>('any');
  const recs = useMemo(() => recommend(entries, catalog, { limit: 16, kind, settings, feedback, includeWatched: rewatch }), [entries, catalog, kind, settings, feedback, rewatch]);
  const profile = useMemo(() => buildProfile(entries, catalog), [entries, catalog]);
  const prefs = settings.prefs;
  const setPrefs = (p: Partial<typeof prefs>) => actions.saveSettings({ prefs: { ...prefs, ...p } });
  const toggleIn = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const hidden = feedback.filter((f) => f.kind === 'not_interested' || f.kind === 'seen');

  return (
    <>
      <PageHeader title="For you" sub="Deterministic and explainable: every pick lists the reasons it scored well. No black box." />
      <DiscoverTabs />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(['any', 'movie', 'tv'] as const).map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{{ any: 'Films & TV', movie: 'Films', tv: 'TV' }[k]}</Chip>)}
        <label className="ml-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={rewatch} onChange={(e) => setRewatch(e.target.checked)} />Include films I have already watched (rewatches)</label>
      </div>
      <Section title="Recommendations" id="recs">
        {recs.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{recs.map((r) => (
          <Card key={r.title.id} className="flex flex-col gap-2 p-3"><TitleCard title={r.title} />
            <p className="text-xs">{r.explanation}</p>
            <details className="text-xs text-muted"><summary className="cursor-pointer">Score breakdown ({r.score.toFixed(2)})</summary><ul className="mt-1 space-y-0.5">{r.reasons.map((x) => <li key={x.label} className="flex justify-between gap-2"><span>{x.label}</span><span className={x.weight >= 0 ? 'text-good' : 'text-bad'}>{x.weight > 0 ? '+' : ''}{x.weight}</span></li>)}</ul></details>
            <div className="mt-auto flex flex-wrap gap-1"><Chip onClick={() => actions.feedback(r.title.id, 'interested')}>Interested</Chip><Chip onClick={() => actions.feedback(r.title.id, 'not_interested')}>Not interested</Chip><Chip onClick={() => actions.feedback(r.title.id, 'seen')}>Already watched</Chip><Chip onClick={() => actions.feedback(r.title.id, 'later')}>Save for later</Chip></div>
          </Card>))}</div> : <Empty title="No recommendations to show">Everything suitable has been watched or dismissed. Try including rewatches.</Empty>}
      </Section>

      <Section title="What I’ve learned about your taste" id="taste" hint={`Based on ${profile.sampleSize} watched titles. Nothing is hidden; adjust anything below.`}>
        <div className="grid gap-4 lg:grid-cols-3">
          {([['Genres', profile.genres, 'g'], ['Directors', profile.directors, 'p'], ['Actors', profile.actors, 'p']] as const).map(([name, list, kindKey]) => (
            <Card key={name}><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{name}</h3>
              {list.filter((a) => a.evidence >= (kindKey === 'g' ? 2 : 2)).length ? <ul className="space-y-1 text-sm">{list.filter((a) => a.evidence >= 2).slice(0, 7).map((a) => (
                <li key={a.key} className="flex items-center justify-between gap-2"><span>{a.label} <span className="text-xs text-muted">({a.evidence})</span></span>
                  <span className="flex items-center gap-1"><span className={`tabular-nums text-xs ${a.score >= 0 ? 'text-good' : 'text-bad'}`}>{a.score > 0 ? '+' : ''}{a.score.toFixed(2)}</span>
                    <Chip active={(kindKey === 'g' ? prefs.boostGenres : prefs.boostPeople).includes(a.key)} aria-label={`Boost ${a.label}`} onClick={() => kindKey === 'g' ? setPrefs({ boostGenres: toggleIn(prefs.boostGenres, a.key) }) : setPrefs({ boostPeople: toggleIn(prefs.boostPeople, a.key) })}>▲</Chip>
                    <Chip active={(kindKey === 'g' ? prefs.muteGenres : prefs.mutePeople).includes(a.key)} aria-label={`Mute ${a.label}`} onClick={() => kindKey === 'g' ? setPrefs({ muteGenres: toggleIn(prefs.muteGenres, a.key) }) : setPrefs({ mutePeople: toggleIn(prefs.mutePeople, a.key) })}>▼</Chip></span></li>))}</ul> : <p className="text-sm text-muted">Needs a few more rated films.</p>}</Card>))}
        </div>
        <p className="mt-3 text-xs text-muted">Scores run from −1 (dislike) to about +1.5 (love), centred on a 6.5/10 rating and shrunk when there is little evidence. ▲ adds a boost, ▼ mutes. Saved in Settings.</p>
        {(prefs.boostGenres.length + prefs.muteGenres.length + prefs.boostPeople.length + prefs.mutePeople.length > 0) && <Btn className="mt-2" variant="ghost" onClick={() => setPrefs({ boostGenres: [], muteGenres: [], boostPeople: [], mutePeople: [] })}>Clear all overrides</Btn>}
      </Section>

      {hidden.length > 0 && <Section title="Dismissed" id="dismissed" hint="These are excluded from recommendations."><div className="flex flex-wrap gap-1.5">{hidden.map((f) => <Chip key={f.titleId} active onClick={() => actions.feedback(f.titleId, null)}>{catalog.get(f.titleId)?.title ?? f.titleId} ({f.kind === 'seen' ? 'seen' : 'not interested'}) ✕</Chip>)}</div></Section>}
    </>
  );
}
