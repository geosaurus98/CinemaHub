'use client';

import { useEffect, useMemo, useState } from 'react';
import { DiscoverTabs } from '@/components/DiscoverTabs';
import { useApp, useKv } from '@/components/Providers';
import { Badge, Btn, Card, Chip, Empty, Field, inputCls, PageHeader, Poster, Section, toast } from '@/components/ui';
import { addParticipant, castVote, decodeSession, encodeSession, encodeVotes, mergeVotes, mutuallyAccepted, newSession, randomAccepted, rankGroup, suggest, type GroupSession, type Vote } from '@/lib/group';
import { newId } from '@/lib/library';
import { STREAMING_SERVICES } from '@/lib/types';

/**
 * Single-device group night, with optional multi-device via links/vote codes (no accounts, no server).
 * Pass-the-phone voting: each person picks their name, votes, and the next person takes over. Votes are anonymous in results.
 */
export default function GroupPage() {
  const { catalog, availability } = useApp();
  const [session, setSession, loaded] = useKv<GroupSession | null>('group:current', null);
  const [who, setWho] = useState<string>('');
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const [random, setRandom] = useState<string | null>(null);
  const [mode, setMode] = useState<'no-objections' | 'unanimous'>('no-objections');

  // Open a shared session from the link fragment (#s=...). The fragment never leaves the browser.
  useEffect(() => {
    if (!loaded) return;
    const m = /#s=([\w-]+)/.exec(window.location.hash);
    if (m) { const s = decodeSession(m[1]!); if (s) { void setSession(s); history.replaceState(null, '', window.location.pathname); toast('Opened shared group session'); } }
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => (session ? rankGroup(session, catalog, { availability }) : []), [session, catalog, availability]);
  const matches = useMemo(() => (session ? q.trim().length >= 2 ? catalog.search(q, 6).filter((t) => t.kind === 'movie') : [] : []), [q, catalog, session]);
  if (!loaded) return null;

  const update = (fn: (s: GroupSession) => GroupSession) => session && setSession(fn(session));
  const link = session ? `${window.location.origin}/discover/group#s=${encodeSession(session)}` : '';
  const accepted = session ? mutuallyAccepted(rows, session, mode) : [];

  return (
    <>
      <PageHeader title="Group movie night" sub="Everyone suggests, everyone votes, no accounts needed." />
      <DiscoverTabs />
      {!session ? (
        <Card className="max-w-lg space-y-3"><Field label="Name this movie night"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Friday at ours" className={inputCls} /></Field>
          <Btn variant="primary" onClick={() => setSession(newSession(name.trim() || 'Movie night', newId('g')))}>Start a session</Btn>
          <p className="text-xs text-muted">Sessions are temporary and live only on this device. Share a link so others can load the same shortlist.</p></Card>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-2"><h2 className="font-display text-2xl font-semibold">{session.name}</h2>
            <Btn onClick={() => { void navigator.clipboard?.writeText(link).then(() => toast('Link copied: it contains your shortlist, not votes')); }}>Copy share link</Btn>
            <Btn variant="danger" onClick={() => { if (confirm('End this session and delete its votes?')) { void setSession(null); setRandom(null); } }}>End session</Btn></div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <div>
              <Section title="1 · Who’s here" id="people"><Card>
                <div className="mb-2 flex flex-wrap gap-1.5">{session.participants.map((p) => <Chip key={p.id} active={who === p.id} onClick={() => setWho(p.id)}>{p.name}</Chip>)}{!session.participants.length && <span className="text-sm text-muted">Add everyone who’s watching.</span>}</div>
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const id = newId('p'); update((s) => addParticipant(s, id, name)); setWho(id); setName(''); }}>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name or nickname" className={inputCls} aria-label="Participant name" /><Btn type="submit">Add</Btn></form></Card></Section>
              <Section title="2 · Suggest films" id="suggest"><Card>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search to add a film" className={inputCls} aria-label="Search films to suggest" />
                <ul className="mt-2 space-y-1">{matches.map((t) => <li key={t.id} className="flex items-center justify-between gap-2 text-sm"><span>{t.title} <span className="text-muted">({t.year}, {t.runtime} min)</span></span><Btn onClick={() => { update((s) => suggest(s, t.id)); setQ(''); }}>Add</Btn></li>)}</ul>
                <div className="mt-3 grid grid-cols-2 gap-3"><Field label={`Max runtime: ${session.maxMinutes ? `${session.maxMinutes} min` : 'any'}`}><input type="range" min={60} max={240} step={15} value={session.maxMinutes ?? 240} onChange={(e) => update((s) => ({ ...s, maxMinutes: Number(e.target.value) >= 240 ? undefined : Number(e.target.value) }))} className="w-full accent-[var(--accent)]" /></Field>
                  <Field label="Group’s services"><div className="flex flex-wrap gap-1">{STREAMING_SERVICES.slice(0, 6).map((s) => <Chip key={s} active={session.services.includes(s)} onClick={() => update((x) => ({ ...x, services: x.services.includes(s) ? x.services.filter((y) => y !== s) : [...x.services, s] }))}>{s}</Chip>)}</div></Field></div></Card></Section>
              <Section title="Multi-device (optional)" id="multi" hint="No server involved. Send the link, then each person sends back a vote code."><Card className="space-y-3 text-sm">
                {who && session.participants.find((p) => p.id === who) && <div><Btn onClick={() => { const p = session.participants.find((x) => x.id === who)!; void navigator.clipboard?.writeText(encodeVotes(session.id, p.id, p.name, session.votes[p.id] ?? {})).then(() => toast('Vote code copied: send it to the host')); }}>Copy {session.participants.find((p) => p.id === who)!.name}’s vote code</Btn></div>}
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const r = mergeVotes(session, code); if (r.error) toast(r.error, 'error'); else { void setSession(r.session); setCode(''); toast('Votes added'); } }}>
                  <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste a vote code from another device" className={inputCls} aria-label="Vote code" /><Btn type="submit">Merge</Btn></form></Card></Section>
            </div>

            <div>
              <Section title={`3 · Vote${who ? ` as ${session.participants.find((p) => p.id === who)?.name ?? ''}` : ''}`} id="vote" hint="Votes are anonymous in the results. Hand the device to the next person when done.">
                {!session.suggestions.length ? <Empty title="No films suggested yet" /> : !who ? <Empty title="Choose who is voting above" /> : <ul className="space-y-2">{session.suggestions.map((id) => {
                  const t = catalog.get(id); const mine = session.votes[who]?.[id];
                  return <li key={id} className="flex items-center gap-3 rounded-xl border border-line bg-raised p-2"><div className="w-10 shrink-0">{t && <Poster title={t} />}</div><div className="min-w-0 flex-1 text-sm font-medium">{t?.title ?? id}<div className="text-xs font-normal text-muted">{t?.runtime ? `${t.runtime} min` : ''}</div></div>
                    {(['like', 'dislike', 'veto'] as Vote[]).map((v) => <Chip key={v} active={mine === v} aria-label={`${v} ${t?.title}`} onClick={() => update((s) => castVote(s, who, id, mine === v ? null : v))}>{{ like: '👍', dislike: '👎', veto: '🚫' }[v]}</Chip>)}</li>; })}</ul>}
              </Section>
              <Section title="Results" id="results" hint="👍 = +1, 👎 = −2, 🚫 veto removes a film. Runtime and service limits apply.">
                {rows.length ? <ol className="space-y-2">{rows.map((r, i) => { const t = catalog.get(r.titleId); return (
                  <li key={r.titleId} className={`flex items-center gap-3 rounded-xl border p-3 ${r.eligible ? 'border-line bg-raised' : 'border-line bg-sunken opacity-60'}`}><span className="w-6 text-center font-display text-lg text-muted">{r.eligible ? i + 1 : '–'}</span>
                    <div className="min-w-0 flex-1"><div className="text-sm font-medium">{t?.title ?? r.titleId}</div><div className="text-xs text-muted">👍 {r.likes} · 👎 {r.dislikes} · 🚫 {r.vetoes}{r.unvoted > 0 ? ` · ${r.unvoted} yet to vote` : ''}</div>{r.reasons.length > 0 && <div className="mt-0.5 flex flex-wrap gap-1">{r.reasons.map((x) => <Badge key={x} tone="muted">{x}</Badge>)}</div>}</div><span className="font-display text-lg tabular-nums">{r.score}</span></li>); })}</ol> : <p className="text-sm text-muted">Results appear once films are suggested.</p>}
                {rows.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Acceptance rule" className="rounded-lg border border-line bg-raised px-2 py-1.5 text-sm"><option value="no-objections">No objections (nobody 👎/🚫)</option><option value="unanimous">Unanimous 👍</option></select>
                  <Btn variant="primary" disabled={!accepted.length} onClick={() => setRandom(randomAccepted(rows, session, Math.random, mode)?.titleId ?? null)}>🎲 Pick randomly from {accepted.length} accepted</Btn></div>}
                {random && <Card className="mt-3 border-accent text-center"><p className="text-xs text-muted">Tonight’s film</p><p className="font-display text-2xl font-semibold">{catalog.get(random)?.title}</p></Card>}
              </Section>
            </div>
          </div>
        </>)}
    </>
  );
}
