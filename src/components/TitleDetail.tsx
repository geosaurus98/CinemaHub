'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getDb } from '@/db/db';
import { languageName, PROVIDER_LABELS, regionName } from '@/lib/catalog';
import { isStale, loadAvailability, loadTitle } from '@/lib/client';
import { formatDate, formatRuntime, usd } from '@/lib/dates';
import { allEpisodes, epKey, episodesUpTo, ratingHeatmap, seasonEpisodes, seriesProgress } from '@/lib/episodes';
import { similarTo } from '@/lib/recommend';
import { isWatched } from '@/lib/library';
import type { Availability, Title } from '@/lib/types';
import { EpisodeHeatmap } from './charts';
import { useApp } from './Providers';
import { Badge, Btn, Card, Chip, Empty, Field, inputCls, ListButtons, Poster, RatingInput, Section, TitleCard, cx, personHref, toast } from './ui';

const ACCESS_LABEL: Record<string, string> = { subscription: 'Subscription', free: 'Free', ads: 'Free with ads', rent: 'Rent', buy: 'Buy' };

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>;
}
const Unknown = ({ children = 'Not provided by the connected sources' }: { children?: string }) => <span className="text-muted italic">{children}</span>;

function AvailabilitySection({ title, trailerKeyOut }: { title: Title; trailerKeyOut: (k: string | undefined) => void }) {
  const { availability, settings, providers } = useApp();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string[]>([]);
  const a: Availability | undefined = availability.get(title.id);
  const live = /^tmdb:/.test(title.id) && !!providers?.configured.tmdb;
  const refresh = async () => {
    setBusy(true);
    const r = await loadAvailability(getDb(), title.id);
    setNote(r.warnings.concat(r.error ? [`Could not refresh: ${r.error}`] : []));
    trailerKeyOut(r.trailerKey);
    setBusy(false);
  };
  useEffect(() => { if (live) void refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [title.id, live]);

  const order = ['subscription', 'free', 'ads', 'rent', 'buy'];
  const grouped = a ? order.map((t) => ({ type: t, offers: a.offers.filter((o) => o.type === t) })).filter((g) => g.offers.length) : [];
  return (
    <Section title={`Where to watch in ${regionName(settings.region)}`} id="availability" action={live && <Btn onClick={refresh} disabled={busy}>{busy ? 'Checking…' : 'Refresh'}</Btn>}>
      {a ? (
        <Card>
          {grouped.length ? grouped.map((g) => (
            <div key={g.type} className="mb-3 last:mb-0"><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{ACCESS_LABEL[g.type]}</div>
              <div className="flex flex-wrap gap-1.5">{g.offers.map((o) => <Badge key={o.service + o.type} tone={settings.services.includes(o.service) && ['subscription', 'free', 'ads'].includes(o.type) ? 'good' : 'default'}>{o.service}{settings.services.includes(o.service) && ['subscription', 'free', 'ads'].includes(o.type) ? ' ✓ yours' : ''}</Badge>)}</div></div>))
            : <p className="text-sm">The provider lists no streaming, rental or purchase options for this title in {regionName(a.region)}.</p>}
          <p className="mt-3 border-t border-line pt-2 text-xs text-muted">
            Source: {a.source}{a.sourceUrl && <> · <a className="text-accent underline" href={a.sourceUrl} target="_blank" rel="noreferrer">provider page</a></>} · updated {formatDate(a.updatedAt)}
            {isStale(a) && <> · <strong className="text-bad">may be out of date</strong></>} · Streaming data provided by JustWatch.
          </p>
        </Card>
      ) : (
        <Empty title="Availability unknown">
          {live ? 'The provider has no record for this title in your region. That does not mean it is unavailable.' : providers?.configured.tmdb ? 'Open this title from a TMDB search to fetch availability.' : 'No streaming data source is connected (it needs a TMDB key), so CinemaHub will not guess. Check your services directly.'}
        </Empty>
      )}
      {note.length > 0 && <p className="mt-2 text-xs text-muted">{note.join(' ')}</p>}
    </Section>
  );
}

function Trailer({ title, keyId }: { title: Title; keyId?: string }) {
  const [play, setPlay] = useState(false);
  if (keyId) {
    return <Section title="Trailer" id="trailer">{play
      ? <div className="aspect-video overflow-hidden rounded-xl border border-line"><iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(keyId)}?autoplay=1`} title={`${title.title} trailer`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div>
      : <Btn onClick={() => setPlay(true)}>▶ Play official trailer (YouTube)</Btn>}</Section>;
  }
  return <Section title="Trailer" id="trailer"><p className="text-sm text-muted">No official trailer is linked for this title. <a className="text-accent underline" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${title.title} ${title.year ?? ''} official trailer`)}`}>Search YouTube</a> (a search link, not an endorsed trailer).</p></Section>;
}

function PersonalPanel({ title }: { title: Title }) {
  const { entryMap, actions, today, settings, feedback } = useApp();
  const e = entryMap.get(title.id);
  const [date, setDate] = useState(today);
  const [service, setService] = useState('');
  const [note, setNote] = useState('');
  const [tag, setTag] = useState('');
  const [custom, setCustom] = useState('');
  const fb = feedback.find((f) => f.titleId === title.id);
  const isTv = title.kind === 'tv';
  return (
    <Card className="space-y-4">
      <ListButtons titleId={title.id} />
      <RatingInput value={e?.rating ?? null} onChange={(r) => actions.rate(title.id, r)} label={isTv ? 'Series rating' : 'Your rating'} />
      <div className="flex items-center gap-3"><span className="w-24 shrink-0 text-xs font-medium text-muted">Priority</span>
        <div className="flex gap-1">{['None', 'Low', 'Medium', 'High'].map((p, i) => <Chip key={p} active={(e?.priority ?? 0) === i} onClick={() => actions.update(title.id, (x) => ({ ...x, priority: i }))}>{p}</Chip>)}</div></div>
      <div className="flex flex-wrap items-center gap-1.5"><span className="w-24 shrink-0 text-xs font-medium text-muted">Feedback</span>
        {(['interested', 'not_interested', 'seen', 'later'] as const).map((k) => <Chip key={k} active={fb?.kind === k} onClick={() => actions.feedback(title.id, fb?.kind === k ? null : k)}>{{ interested: 'Interested', not_interested: 'Not interested', seen: 'Already watched', later: 'Save for later' }[k]}</Chip>)}</div>
      {!isTv && (
        <form className="grid gap-2 border-t border-line pt-3 sm:grid-cols-[auto_auto_1fr_auto]" onSubmit={(ev) => { ev.preventDefault(); void actions.logView(title.id, { date: date || null, service: service || undefined, note: note || undefined, rating: e?.rating ?? undefined }).then(() => { toast(`Logged ${title.title}`); setNote(''); }); }}>
          <Field label="Date watched"><input type="date" value={date} max={today} onChange={(x) => setDate(x.target.value)} className={inputCls} /></Field>
          <Field label="Service"><select value={service} onChange={(x) => setService(x.target.value)} className={inputCls}><option value="">—</option>{['Cinema', 'Disc / owned', ...settings.services].map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Note"><input value={note} onChange={(x) => setNote(x.target.value)} className={inputCls} placeholder="Optional" /></Field>
          <div className="flex items-end"><Btn variant="primary" type="submit">Log viewing</Btn></div>
        </form>)}
      {e && e.views.length > 0 && (
        <div><h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Viewing history ({e.views.length})</h3>
          <ul className="divide-y divide-line text-sm">{[...e.views].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).map((v) => <li key={v.id} className="flex items-center justify-between gap-2 py-1.5"><span>{v.date ? formatDate(v.date) : <span className="text-muted italic">Undated</span>}{v.service && <span className="text-muted"> · {v.service}</span>}{v.note && <span className="text-muted"> · {v.note}</span>}</span><button className="text-xs text-muted underline" onClick={() => actions.deleteView(title.id, v.id)} aria-label="Delete viewing">Remove</button></li>)}</ul></div>)}
      <div><span className="mb-1 block text-xs font-medium text-muted">Custom lists</span><div className="mb-2 flex flex-wrap gap-1">{(e?.customLists ?? []).map((l) => <Chip key={l} active onClick={() => actions.update(title.id, (y) => ({ ...y, customLists: y.customLists.filter((z) => z !== l) }))}>{l} ✕</Chip>)}</div>
        <form onSubmit={(ev) => { ev.preventDefault(); const l = custom.trim(); if (l) void actions.update(title.id, (y) => (y.customLists.includes(l) ? y : { ...y, customLists: [...y.customLists, l] })); setCustom(''); }} className="flex gap-2"><input value={custom} onChange={(x) => setCustom(x.target.value)} className={inputCls} placeholder="e.g. Rainy Sunday picks" aria-label="Add to custom list" /><Btn type="submit">Add</Btn></form></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Notes"><textarea value={e?.notes ?? ''} onChange={(x) => actions.update(title.id, (y) => ({ ...y, notes: x.target.value }))} rows={3} className={inputCls} placeholder="Private notes" /></Field>
        <div><span className="mb-1 block text-xs font-medium text-muted">Tags</span><div className="mb-2 flex flex-wrap gap-1">{(e?.tags ?? []).map((t) => <Chip key={t} active onClick={() => actions.update(title.id, (y) => ({ ...y, tags: y.tags.filter((z) => z !== t) }))}>{t} ✕</Chip>)}</div>
          <form onSubmit={(ev) => { ev.preventDefault(); const t = tag.trim().toLowerCase(); if (t) void actions.update(title.id, (y) => (y.tags.includes(t) ? y : { ...y, tags: [...y.tags, t] })); setTag(''); }} className="flex gap-2"><input value={tag} onChange={(x) => setTag(x.target.value)} className={inputCls} placeholder="Add tag" aria-label="Add tag" /><Btn type="submit">Add</Btn></form></div>
      </div>
    </Card>
  );
}

function TvPanel({ title }: { title: Title }) {
  const { progress, actions, today } = useApp();
  const [sel, setSel] = useState<string | undefined>();
  const [open, setOpen] = useState<number | null>(1);
  const prog = useMemo(() => seriesProgress(title, progress, today), [title, progress, today]);
  const watched = useMemo(() => new Set(progress.filter((p) => p.titleId === title.id).map((p) => epKey(p.season, p.episode))), [progress, title.id]);
  const map = useMemo(() => ratingHeatmap(title), [title]);
  const eps = allEpisodes(title);
  const selEp = sel ? eps.find((e) => epKey(e.season, e.number) === sel) : undefined;
  if (!title.seasons?.length) return <Empty title="No episode data for this series">The connected sources did not return seasons or episodes.</Empty>;
  return (
    <>
      <Section title="Progress" id="progress">
        <Card>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"><span><strong className="font-display text-2xl tabular-nums">{prog.watched}</strong> / {prog.aired} aired episodes watched ({prog.percent}%)</span>
            {prog.completedSeasons.length > 0 && <span>Completed seasons: {prog.completedSeasons.map((s) => `S${s}`).join(', ')}</span>}
            {prog.finished && <Badge tone="good">Finished</Badge>}</div>
          <div className="mt-2 h-2 overflow-hidden rounded bg-sunken" role="progressbar" aria-valuenow={prog.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Series progress"><div className="h-full bg-accent" style={{ width: `${prog.percent}%` }} /></div>
          {prog.next && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span>Next: <strong>S{prog.next.season}E{prog.next.number}</strong> {prog.next.title}</span><Btn variant="primary" onClick={() => actions.markEpisodes(title, [prog.next!], true)}>Mark watched</Btn></div>}
          {prog.upcoming.length > 0 && <p className="mt-3 text-sm text-muted">Upcoming: {prog.upcoming.slice(0, 3).map((e) => `S${e.season}E${e.number} on ${formatDate(e.airDate)}`).join(' · ')}</p>}
        </Card>
      </Section>
      <Section title="Episode ratings" id="heatmap" hint={`Ratings: ${PROVIDER_LABELS[eps.find((e) => e.ratingProvider)?.ratingProvider ?? ''] ?? 'none supplied'}. Click an episode for details.`}>
        <Card><EpisodeHeatmap map={map} watched={watched} selected={sel} onPick={(s, e) => setSel(epKey(s, e))} />
          {map.best && map.worst && <p className="mt-3 text-sm text-muted">Strongest: <strong className="text-fg">S{map.best.season}E{map.best.number} {map.best.title}</strong> ({map.best.rating?.toFixed(1)}) · Weakest: <strong className="text-fg">S{map.worst.season}E{map.worst.number} {map.worst.title}</strong> ({map.worst.rating?.toFixed(1)})</p>}
          {selEp && <div className="mt-3 rounded-lg bg-sunken p-3 text-sm"><div className="font-medium">S{selEp.season}E{selEp.number} · {selEp.title}</div><div className="text-xs text-muted">{formatDate(selEp.airDate)}{selEp.runtime ? ` · ${selEp.runtime} min` : ''}{selEp.rating != null ? ` · ${selEp.rating.toFixed(1)} (${PROVIDER_LABELS[selEp.ratingProvider ?? ''] ?? selEp.ratingProvider})` : ' · not yet rated'}</div>
            {selEp.overview && <p className="mt-1">{selEp.overview}</p>}
            <div className="mt-2 flex gap-2"><Btn onClick={() => actions.markEpisodes(title, [selEp], !watched.has(epKey(selEp.season, selEp.number)))}>{watched.has(epKey(selEp.season, selEp.number)) ? 'Mark unwatched' : 'Mark watched'}</Btn>
              <Btn onClick={() => actions.markEpisodes(title, episodesUpTo(title, selEp.season, selEp.number, today), true)}>Mark everything up to here</Btn></div></div>}
        </Card>
      </Section>
      <Section title="Seasons & episodes" id="seasons">
        <div className="space-y-2">
          {title.seasons.map((s) => {
            const sp = prog.seasons.find((x) => x.season === s.number)!;
            const aired = seasonEpisodes(title, s.number, today);
            const avg = map.seasonAverages.find((a) => a.season === s.number)?.average;
            return (
              <div key={s.number} className="rounded-xl border border-line bg-raised">
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <button className="flex flex-1 items-center gap-2 text-left font-medium" aria-expanded={open === s.number} onClick={() => setOpen(open === s.number ? null : s.number)}><span aria-hidden="true">{open === s.number ? '▾' : '▸'}</span>Season {s.number}<span className="text-xs font-normal text-muted">{sp.watched}/{sp.aired} watched{sp.total > sp.aired ? ` · ${sp.total - sp.aired} upcoming` : ''}{avg != null ? ` · avg ${avg.toFixed(2)}` : ''}</span>{sp.complete && <Badge tone="good">Complete</Badge>}</button>
                  <Btn onClick={() => actions.markEpisodes(title, aired, true)} disabled={sp.watched === sp.aired}>Mark season watched</Btn>
                  <Btn variant="ghost" onClick={() => actions.markEpisodes(title, aired, false)} disabled={sp.watched === 0}>Clear</Btn>
                </div>
                {open === s.number && <ul className="divide-y divide-line border-t border-line">{s.episodes.map((e) => {
                  const w = watched.has(epKey(e.season, e.number)); const future = !!e.airDate && e.airDate > today;
                  return <li key={e.number} className="flex items-start gap-3 px-4 py-2 text-sm">
                    <input type="checkbox" className="mt-1 h-4 w-4" checked={w} disabled={future} aria-label={`Mark S${e.season}E${e.number} ${e.title} watched`} onChange={() => actions.markEpisodes(title, [e], !w)} />
                    <div className="min-w-0 flex-1"><div className={cx('font-medium', w && 'text-muted line-through')}>{e.number}. {e.title}</div><div className="text-xs text-muted">{future ? `Airs ${formatDate(e.airDate)}` : formatDate(e.airDate)}{e.runtime ? ` · ${e.runtime} min` : ''}</div>{e.overview && <p className="mt-0.5 text-xs">{e.overview}</p>}</div>
                    {e.rating != null ? <Badge tone="accent">★ {e.rating.toFixed(1)}</Badge> : <span className="text-xs text-muted">{future ? 'upcoming' : '—'}</span>}</li>;
                })}</ul>}
              </div>);
          })}
        </div>
      </Section>
    </>
  );
}

export function TitleDetail({ id, expect }: { id: string; expect: 'movie' | 'tv' }) {
  const { catalog, entries, actions } = useApp();
  const local = catalog.get(id);
  const [remote, setRemote] = useState<Title | null>(null);
  const [loadState, setLoadState] = useState<{ loading: boolean; warnings: string[]; error?: string; stale?: boolean }>({ loading: false, warnings: [] });
  const [trailerKey, setTrailerKey] = useState<string | undefined>();
  const title = local ?? remote;

  useEffect(() => {
    setTrailerKey(undefined);
    if (local && !/^(tmdb|tvmaze):/.test(id)) return;
    let alive = true;
    setLoadState({ loading: true, warnings: [] });
    loadTitle(getDb(), id).then((r) => { if (!alive) return; setRemote(r.data); setLoadState({ loading: false, warnings: r.warnings, error: r.error, stale: r.stale }); });
    return () => { alive = false; };
  }, [id, local]);

  const related = useMemo(() => (title ? similarTo(title.id, catalog, entries, 8) : []), [title, catalog, entries]);
  const col = title?.collectionId ? catalog.collections.get(title.collectionId) : undefined;

  if (!title) {
    return loadState.loading ? <p className="text-muted" role="status">Loading…</p>
      : <Empty title="Title not found" action={<Link href={expect === 'tv' ? '/tv' : '/movies'}><Btn>Back to browse</Btn></Link>}>{loadState.error ? `Could not load it: ${loadState.error}` : 'It is not in your catalogue. Search for it in Discover.'}</Empty>;
  }
  const t = title;
  const name = t.title.replace(/\s*\(fictional demo.*?\)$/, '');
  const fictional = t.title !== name;
  return (
    <article>
      <div className="relative -mx-4 -mt-6 mb-6 overflow-hidden lg:-mx-8">
        {t.backdrop ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={t.backdrop} alt="" className="h-56 w-full object-cover sm:h-72" />
          : <div className="poster-art h-56 w-full sm:h-72" style={{ ['--h' as string]: t.hue }} />}
        <div className="backdrop-fade absolute inset-0" />
      </div>
      <div className="-mt-32 grid gap-6 sm:-mt-40 md:grid-cols-[14rem_1fr]">
        <div className="relative mx-auto w-44 md:w-56"><Poster title={t} priority className="shadow-2xl" /></div>
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted"><Badge tone="accent">{t.kind === 'tv' ? ({ miniseries: 'Miniseries', documentary: 'Documentary series', series: 'TV series' } as const)[t.tvFormat ?? 'series'] : 'Film'}</Badge>
            {t.provenance.source === 'demo' && <Badge tone="muted">{fictional ? 'Fictional demo series' : 'Demo data'}</Badge>}{loadState.stale && <Badge tone="muted">Saved copy</Badge>}{t.status && <span>{t.status}</span>}</div>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-5xl">{name}</h1>
          {t.originalTitle && <p className="text-sm text-muted">Original title: {t.originalTitle}</p>}
          <p className="mt-1 text-sm text-muted">{[t.year, t.kind === 'movie' ? formatRuntime(t.runtime) : t.runtime ? `${t.runtime} min episodes` : null, t.certification && `${t.certification.value} (${regionName(t.certification.region)})`].filter(Boolean).join(' · ')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{t.genres.map((g) => <Badge key={g}>{g}</Badge>)}</div>
          {t.tagline && <p className="mt-3 font-display text-lg italic text-muted">“{t.tagline}”</p>}
          {t.overview ? <p className="mt-3 max-w-3xl text-[15px] leading-relaxed">{t.overview}</p> : <p className="mt-3 text-sm text-muted italic">No synopsis supplied.</p>}
          {t.directors.length > 0 && <p className="mt-3 text-sm"><span className="text-muted">{t.kind === 'tv' ? 'Created by' : 'Directed by'} </span>{t.directors.map((d, i) => <span key={d.personId}>{i > 0 && ', '}<Link className="font-medium hover:underline" href={personHref(d.personId)}>{d.name}</Link></span>)}</p>}
          {col && <p className="mt-1 text-sm"><span className="text-muted">Part of </span><Link className="font-medium text-accent hover:underline" href={`/movies/franchises/${encodeURIComponent(t.collectionId!)}`}>{col.name}</Link></p>}
        </div>
      </div>
      {loadState.warnings.length > 0 && <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-xs">{loadState.warnings.join(' ')}</p>}
      {loadState.error && !loadState.stale && !local && <p className="mt-4 text-xs text-bad">{loadState.error}</p>}

      <div className="mt-8"><Section title="Your take" id="personal"><PersonalPanel title={t} /></Section></div>

      {t.kind === 'tv' && <TvPanel title={t} />}
      <AvailabilitySection title={t} trailerKeyOut={setTrailerKey} />
      <Trailer title={t} keyId={trailerKey} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Details" id="details">
          <Card><Facts rows={[
            ['Release date', t.releaseDate ? formatDate(t.releaseDate) : t.year ?? <Unknown />],
            ['Languages', t.languages.length ? t.languages.map(languageName).join(', ') : <Unknown />],
            ['Countries', t.countries.length ? t.countries.map(regionName).join(', ') : <Unknown />],
            ['Production', t.companies.length ? t.companies.join(', ') : <Unknown />],
            ...(t.kind === 'movie' ? [['Budget', t.budget != null ? usd(t.budget) : <Unknown />] as [string, React.ReactNode], ['Box office', t.revenue != null ? <span>{usd(t.revenue)} <span className="text-xs text-muted">(worldwide gross, not a measure of quality)</span></span> : <Unknown />] as [string, React.ReactNode]] : []),
            ['Writers', t.writers.length ? t.writers.map((w, i) => <span key={w.personId}>{i > 0 && ', '}<Link className="hover:underline" href={personHref(w.personId)}>{w.name}</Link></span>) : <Unknown />],
          ]} />
            <p className="mt-3 text-xs text-muted">Source: {t.provenance.source}{t.provenance.fetchedAt ? ` · fetched ${formatDate(t.provenance.fetchedAt)}` : ''}{t.provenance.url && <> · <a className="text-accent underline" href={t.provenance.url} target="_blank" rel="noreferrer">provider page</a></>}{Object.keys(t.provenance.ids).length > 0 && ` · ids: ${Object.entries(t.provenance.ids).filter(([k]) => !/name/i.test(k)).map(([k, v]) => `${k} ${v}`).join(', ')}`}</p></Card>
        </Section>
        <Section title="Ratings & awards" id="ratings">
          <Card>
            {t.ratings.length ? <ul className="space-y-1.5 text-sm">{t.ratings.map((r) => <li key={r.provider} className="flex items-baseline justify-between gap-2"><span>{PROVIDER_LABELS[r.provider] ?? r.provider}</span><span className="tabular-nums"><strong>{r.scale === 100 ? `${r.score}%` : `${r.score.toFixed(1)}/10`}</strong>{r.votes != null && <span className="text-xs text-muted"> · {r.votes.toLocaleString('en-NZ')} votes</span>}</span></li>)}</ul> : <Unknown>No external ratings from the connected sources.</Unknown>}
            <p className="mt-2 text-xs text-muted">Scores from different providers measure different things on different scales, so CinemaHub never averages them together.</p>
            <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Awards &amp; nominations</h3>
            {t.awards?.length ? <ul className="list-disc space-y-0.5 pl-5 text-sm">{t.awards.slice(0, 12).map((a) => <li key={a}>{a}</li>)}</ul> : <Unknown>No awards data from the connected sources (OMDb / Wikidata). Absence here does not mean none.</Unknown>}
          </Card>
        </Section>
      </div>

      <Section title="Cast" id="cast" hint={t.kind === 'tv' ? 'Season-by-season cast changes are not supplied by the connected sources.' : undefined}>
        {t.cast.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{t.cast.slice(0, 15).map((c) => <Link key={c.personId} href={personHref(c.personId)} className="rounded-lg border border-line bg-raised p-3 hover:bg-sunken"><div className="text-sm font-medium">{c.name}</div>{c.character && <div className="text-xs text-muted">{c.character}</div>}</Link>)}</div> : <Unknown>No cast listed.</Unknown>}
      </Section>

      {related.length > 0 && <Section title="Related" id="related" hint="Same franchise, director, cast or genres. You have not seen these yet."><div className="scroll-x">{related.map((r) => <div key={r.title.id} className="w-32 sm:w-36"><TitleCard title={r.title} footer={<p className="mt-1 text-xs text-muted">{r.reasons[0]}</p>} /></div>)}</div></Section>}
      <div className="no-print mt-8 flex flex-wrap gap-3 text-xs text-muted">
        <span>{isWatched(entries.find((e) => e.titleId === t.id)) ? 'In your watched history.' : ''}</span>
        {t.kind === 'movie' && <Link className="underline" href={`/movies/compare?a=${encodeURIComponent(t.id)}`}>Compare with another film</Link>}
        {entries.some((e) => e.titleId === t.id) && <button className="underline" onClick={() => { if (confirm('Remove this title and all your data for it (ratings, viewings, notes)?')) void actions.removeEntry(t.id); }}>Remove from library</button>}
      </div>
    </article>
  );
}
