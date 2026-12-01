'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Bars, ForceGraph } from '@/components/charts';
import { useApp } from '@/components/Providers';
import { Badge, Btn, Card, Empty, PageHeader, Section, TitleCard, personHref, titleHref } from '@/components/ui';
import { decadeOf, primaryRating, ratingOutOf10 } from '@/lib/catalog';
import { formatDate, usd } from '@/lib/dates';
import { collaborators, egoNetwork, filmographyProgress } from '@/lib/graph';
import { isWatched } from '@/lib/library';

interface Bio { name: string; bio?: string; born?: string; died?: string; birthplace?: string; image?: string }

export default function PersonPage() {
  const { id: raw } = useParams<{ id: string }>();
  const id = decodeURIComponent(raw);
  const { catalog, entries, entryMap, actions } = useApp();
  const person = catalog.people.get(id);
  const [bio, setBio] = useState<Bio | null>(null);
  const [bioNote, setBioNote] = useState('');
  useEffect(() => {
    fetch(`/api/person/${encodeURIComponent(id)}`).then((r) => r.json()).then((j: { data?: Bio | null; reason?: string }) => { setBio(j.data ?? null); setBioNote(j.reason ?? ''); }).catch(() => setBioNote('Offline: biography unavailable.'));
  }, [id]);

  const film = useMemo(() => catalog.filmography(id), [catalog, id]);
  const collab = useMemo(() => collaborators(catalog, id, 10), [catalog, id]);
  const net = useMemo(() => egoNetwork(catalog, id, entries, 2, 60), [catalog, id, entries]);
  const progress = useMemo(() => filmographyProgress(catalog, id, 'any', entries), [catalog, id, entries]);
  const best = useMemo(() => [...film].filter((f) => primaryRating(f.title)).sort((a, b) => ratingOutOf10(primaryRating(b.title)!) - ratingOutOf10(primaryRating(a.title)!)).slice(0, 6), [film]);
  const genres = useMemo(() => { const m = new Map<string, number>(); film.forEach((f) => f.title.genres.forEach((g) => m.set(g, (m.get(g) ?? 0) + 1))); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count })); }, [film]);
  const decades = useMemo(() => { const m = new Map<number, number>(); film.forEach((f) => f.title.year && m.set(decadeOf(f.title.year), (m.get(decadeOf(f.title.year)) ?? 0) + 1)); return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([d, count]) => ({ name: `${d}s`, count })); }, [film]);
  const awards = useMemo(() => film.flatMap((f) => (f.title.awards ?? []).map((a) => ({ a, t: f.title.title }))), [film]);

  if (!person) return <Empty title="Person not found" action={<Link href="/people"><Btn>Back to people</Btn></Link>}>They are not credited on any title in your catalogue.</Empty>;
  const roles = [...new Set(person.roles.map((r) => r.role))];
  const withRev = film.filter((f) => f.title.revenue != null);

  return (
    <>
      <PageHeader title={person.name} sub={<>{roles.map((r) => ({ director: 'Director', writer: 'Writer', cast: 'Actor' })[r]).join(' · ')} · {film.length} title{film.length === 1 ? '' : 's'} in your catalogue</>} />
      <Card className="mb-6 flex gap-4">
        {bio?.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={bio.image} alt={`Portrait of ${person.name}`} className="h-32 w-24 rounded-lg object-cover" />}
        <div className="text-sm">{bio?.bio ? <><p className="whitespace-pre-line leading-relaxed">{bio.bio.slice(0, 900)}{bio.bio.length > 900 ? '…' : ''}</p><p className="mt-2 text-xs text-muted">{[bio.born && `Born ${formatDate(bio.born)}`, bio.birthplace, bio.died && `Died ${formatDate(bio.died)}`].filter(Boolean).join(' · ')} · Biography via TMDB.</p></> : <p className="text-muted italic">Biography not available. {bioNote || 'It is supplied by TMDB when connected.'}</p>}</div>
      </Card>

      {progress && progress.total > 0 && (
        <Section title="Your progress" id="progress"><Card>
          <div className="flex items-baseline justify-between"><span className="text-sm">Watched <strong className="font-display text-2xl tabular-nums">{progress.watched}</strong> of {progress.total} films</span><span className="text-sm text-muted">{progress.percent}%</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded bg-sunken" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Filmography completion"><div className="h-full bg-accent" style={{ width: `${progress.percent}%` }} /></div>
          {progress.remaining.length > 0 ? <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">Challenge: watch them all. Remaining: {progress.remaining.slice(0, 5).map((t) => t.title).join(', ')}{progress.remaining.length > 5 ? ` +${progress.remaining.length - 5} more` : ''}</span><Btn onClick={() => progress.remaining.forEach((t) => actions.setList(t.id, 'want', true))}>Add remaining to watchlist</Btn></div> : <p className="mt-3 text-sm text-good">🎉 Challenge complete!</p>}</Card></Section>)}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Highest rated" id="best" hint="By each title’s own provider score."><div className="scroll-x">{best.map((f) => <div key={f.title.id} className="w-32"><TitleCard title={f.title} /></div>)}</div></Section>
        <Section title="Genres" id="genres"><Card><Bars horizontal data={genres} x="name" y="count" label="Titles by genre" height={180} /></Card></Section>
        <Section title="Career timeline" id="timeline"><Card><Bars data={decades} x="name" y="count" label="Titles per decade" height={180} /></Card></Section>
        <Section title="Frequent collaborators" id="collab"><Card><ul className="space-y-1.5 text-sm">{collab.map((c) => <li key={c.personId} className="flex justify-between gap-2"><Link className="hover:underline" href={personHref(c.personId)}>{c.name}</Link><span className="text-muted">{c.films.length} film{c.films.length === 1 ? '' : 's'}</span></li>)}</ul></Card></Section>
      </div>

      <Section title="Collaboration network" id="network" hint="People and films around this person. Green films are ones you have watched. Click a node to open it."><ForceGraph nodes={net.nodes} links={net.links} centerId={id} onSelect={(n) => { window.location.href = n.type === 'person' ? personHref(n.id) : titleHref(catalog.get(n.id) ?? { id: n.id, kind: 'movie' }); }} />
        <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted">List view (keyboard accessible)</summary><ul className="mt-1 columns-2 gap-4">{net.nodes.map((n) => <li key={n.id}><Link className="hover:underline" href={n.type === 'person' ? personHref(n.id) : titleHref(catalog.get(n.id) ?? { id: n.id, kind: 'movie' })}>{n.type === 'person' ? '👤' : '🎞'} {n.label}</Link></li>)}</ul></details></Section>

      <Section title="Filmography" id="filmography">
        <div className="overflow-x-auto rounded-xl border border-line bg-raised"><table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="p-2">Year</th><th>Title</th><th>Role</th><th>Rating</th><th>You</th></tr></thead>
          <tbody>{film.map(({ title, roles: r }) => { const e = entryMap.get(title.id); const pr = primaryRating(title); return (
            <tr key={title.id} className="border-b border-line last:border-0"><td className="p-2 tabular-nums text-muted">{title.year ?? '—'}</td><td><Link className="font-medium hover:underline" href={titleHref(title)}>{title.title}</Link></td><td className="text-xs text-muted">{r.map((x) => ({ director: 'Director', writer: 'Writer', cast: title.cast.find((c) => c.personId === id)?.character ?? 'Cast' })[x]).join(', ')}</td><td className="tabular-nums">{pr ? pr.score.toFixed(1) : '—'}</td><td>{isWatched(e) ? <Badge tone="good">{e?.rating != null ? `✓ ${e.rating}` : '✓'}</Badge> : <span className="text-muted">—</span>}</td></tr>); })}</tbody></table></div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Box office history" id="boxoffice" hint="Worldwide gross where a provider supplies it. Commercial success is not a measure of quality.">
          <Card>{withRev.length ? <ul className="space-y-1 text-sm">{withRev.map((f) => <li key={f.title.id} className="flex justify-between"><span>{f.title.title} ({f.title.year})</span><span className="tabular-nums">{usd(f.title.revenue!)}</span></li>)}</ul> : <p className="text-sm text-muted italic">No box office data from the connected sources.</p>}
            {film.length - withRev.length > 0 && withRev.length > 0 && <p className="mt-2 text-xs text-muted">{film.length - withRev.length} title{film.length - withRev.length === 1 ? ' has' : 's have'} no figure available (unknown, not zero).</p>}</Card></Section>
        <Section title="Awards" id="awards"><Card>{awards.length ? <ul className="list-disc space-y-0.5 pl-5 text-sm">{awards.slice(0, 10).map((x, i) => <li key={i}>{x.a} <span className="text-muted">— {x.t}</span></li>)}</ul> : <p className="text-sm text-muted italic">No awards data from the connected sources. It comes from OMDb and Wikidata for TMDB-sourced titles.</p>}</Card></Section>
      </div>
    </>
  );
}
