'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/components/Providers';
import { Badge, Btn, Card, Chip, PageHeader, Section, toast } from '@/components/ui';
import { applyImport, FORMAT_LABELS, parseImport, type ParseResult } from '@/lib/importers';
import { SAMPLE_TAG } from '@/lib/sample';
import { STREAMING_SERVICES, type Settings } from '@/lib/types';
import { nzDateKey } from '@/lib/dates';
import { regionName } from '@/lib/catalog';

interface Cap { id: string; label: string; configured: boolean; keyRequired: boolean; provides: string[]; attribution: string; terms: string }

function save(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ImportPanel() {
  const { catalog, entries, actions } = useApp();
  const [files, setFiles] = useState<{ name: string; parsed: ParseResult }[]>([]);
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const onFiles = async (list: FileList | null) => {
    if (!list) return;
    const out: typeof files = [];
    for (const f of Array.from(list)) {
      if (f.size > 25 * 1024 * 1024) { toast(`${f.name} is too large (25 MB limit)`, 'error'); continue; }
      out.push({ name: f.name, parsed: parseImport(f.name, await f.text()) });
    }
    setFiles(out);
  };
  const preview = useMemo(() => files.map((f) => ({ ...f, dry: f.parsed.records.length ? applyImport(f.parsed.records, catalog, entries, { overwriteRatings: overwrite }) : null })), [files, catalog, entries, overwrite]);
  const total = preview.reduce((n, f) => n + (f.dry?.report.total ?? 0), 0);

  const run = async () => {
    setBusy(true);
    try {
      let current = entries; let added = 0, created = 0;
      for (const f of files) {
        if (!f.parsed.records.length) continue;
        const known = { titles: [...catalog.titles] };
        const o = applyImport(f.parsed.records, known, current, { overwriteRatings: overwrite });
        await actions.importOutcome(o);
        const byId = new Map(current.map((e) => [e.titleId, e])); o.entries.forEach((e) => byId.set(e.titleId, e)); current = [...byId.values()];
        added += o.report.added; created += o.report.created;
        known.titles.push(...o.stubs);
      }
      toast(`Imported ${total} records (${added} new library entries, ${created} titles not in the catalogue kept as local titles)`);
      setFiles([]); if (input.current) input.current.value = '';
    } finally { setBusy(false); }
  };

  return (
    <Card className="space-y-4">
      <p className="text-sm">Import your existing collection: nothing needs re-entering. Supported: <strong>Python movie_manager</strong> (<code>movies.json</code> or its CSV), <strong>Movies/movie_data.csv</strong>, <strong>Movies/Movie_List.csv</strong>, <strong>Letterboxd</strong> exports (diary, ratings, watched, watchlist), <strong>IMDb</strong> ratings/watchlist exports and CinemaHub CSV. Files are read in your browser and never uploaded.</p>
      <input ref={input} type="file" multiple accept=".csv,.json,text/csv,application/json" onChange={(e) => void onFiles(e.target.files)} aria-label="Choose files to import" className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-line file:bg-raised file:px-3 file:py-1.5" />
      {preview.map((f) => (
        <div key={f.name} className="rounded-lg border border-line bg-bg p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2"><strong>{f.name}</strong><Badge tone={f.parsed.format === 'unknown' ? 'muted' : 'accent'}>{FORMAT_LABELS[f.parsed.format]}</Badge></div>
          {f.dry ? <p className="mt-1">{f.dry.report.total} records · {f.dry.report.matched} matched to the catalogue · {f.dry.report.created} kept as local titles · {f.dry.report.added} new / {f.dry.report.updated} merged into existing entries</p> : <p className="mt-1 text-muted">Nothing importable.</p>}
          {f.parsed.warnings.slice(0, 5).map((w) => <p key={w} className="mt-1 text-xs text-muted">⚠ {w}</p>)}
          {f.dry && f.dry.report.lowConfidence.length > 0 && <details className="mt-1 text-xs"><summary className="cursor-pointer">{f.dry.report.lowConfidence.length} fuzzy matches to double-check</summary><ul className="mt-1">{f.dry.report.lowConfidence.slice(0, 20).map((l) => <li key={l.title}>“{l.title}” ({l.year ?? '?'}) → {l.matchedTo} ({Math.round(l.confidence * 100)}%)</li>)}</ul></details>}
        </div>))}
      {files.length > 0 && <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />Overwrite my existing ratings with imported ones</label>
        <Btn variant="primary" disabled={busy || total === 0} onClick={() => void run()}>{busy ? 'Importing…' : `Import ${total} records`}</Btn></div>}
      <p className="text-xs text-muted">Re-importing the same file is safe: matches are merged, viewings are not duplicated, and your existing ratings are kept unless you choose otherwise. Your original repositories are never modified.</p>
    </Card>
  );
}

export default function SettingsPage() {
  const { settings, actions, providers, entries, catalog } = useApp();
  const [caps, setCaps] = useState<Cap[] | null>(null);
  const restoreInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  useEffect(() => { fetch('/api/providers').then((r) => r.json()).then((j: { providers: Cap[] }) => setCaps(j.providers)).catch(() => setCaps(null)); }, []);
  const sampleCount = entries.filter((e) => e.tags.includes(SAMPLE_TAG)).length;
  const set = (p: Partial<Settings>) => actions.saveSettings(p);

  return (
    <>
      <PageHeader title="Settings" sub="Everything is stored on this device unless you export it." />
      <Section title="Appearance" id="appearance"><div className="flex gap-2">{(['system', 'light', 'dark'] as const).map((t) => <Chip key={t} active={settings.theme === t} onClick={() => set({ theme: t })}>{t[0]!.toUpperCase() + t.slice(1)}</Chip>)}</div><p className="mt-2 text-xs text-muted">Region {regionName(settings.region)} · currency NZD · Pacific/Auckland time · New Zealand English.</p></Section>

      <Section title="My streaming services" id="services" hint="Used to highlight where things are available. Availability itself only comes from a connected provider.">
        <div className="flex flex-wrap gap-2">{STREAMING_SERVICES.map((s) => <Chip key={s} active={settings.services.includes(s)} onClick={() => set({ services: settings.services.includes(s) ? settings.services.filter((x) => x !== s) : [...settings.services, s] })}>{s}</Chip>)}</div></Section>

      <Section title="Import my collection" id="import"><ImportPanel /></Section>

      <Section title="Backup & restore" id="backup" hint="A backup contains your whole library, viewing history, rankings, game stats and settings.">
        <Card className="space-y-3"><div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={async () => { const b = await actions.backup(); save(`cinemahub-backup-${nzDateKey()}.json`, JSON.stringify(b), 'application/json'); toast('Backup downloaded'); }}>Download backup</Btn>
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} aria-label="Restore mode" className="rounded-lg border border-line bg-raised px-2 text-sm"><option value="replace">Replace everything</option><option value="merge">Merge into current data</option></select>
          <Btn onClick={() => restoreInput.current?.click()}>Restore from backup…</Btn>
          <input ref={restoreInput} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            let json: unknown; try { json = JSON.parse(await f.text()); } catch { toast('That file is not valid JSON.', 'error'); return; }
            if (mode === 'replace' && !confirm('Replace ALL current data with this backup? This cannot be undone.')) return;
            const r = await actions.restore(json, mode);
            if (r.ok) toast(`Restored ${r.counts.library} library entries`); else toast(r.error, 'error');
            e.target.value = '';
          }} /></div>
          <p className="text-xs text-muted">The backup file is validated completely before anything changes, so a damaged file can never leave you with half a library. Cross-device sync is optional and not enabled: move data between your phone and PC with a backup file.</p></Card></Section>

      <Section title="Data sources" id="data" hint="CinemaHub works fully offline with the demonstration catalogue. Connect providers on the server for real data.">
        <div className="mb-3 flex items-center gap-3 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={settings.useDemo} onChange={(e) => set({ useDemo: e.target.checked })} />Include the demonstration catalogue ({catalog.titles.filter((t) => t.provenance.source === 'demo').length} titles)</label></div>
        <div className="grid gap-3 md:grid-cols-2">{(caps ?? []).map((c) => (
          <Card key={c.id}><div className="flex items-center justify-between"><strong>{c.label}</strong>{c.configured ? <Badge tone="good">Connected</Badge> : <Badge tone="muted">{c.keyRequired ? 'Needs API key' : 'Unavailable'}</Badge>}</div>
            <p className="mt-1 text-xs text-muted">Provides: {c.provides.join(', ')}</p><p className="mt-1 text-xs">{c.terms}</p><p className="mt-1 text-xs text-muted">{c.attribution}</p></Card>))}
          {!caps && <p className="text-sm text-muted">Provider status unavailable offline.</p>}</div>
        <p className="mt-3 text-xs text-muted">Server region: {providers?.region ?? '—'}. Keys live in server environment variables (<code>TMDB_API_READ_TOKEN</code>, <code>OMDB_API_KEY</code>) and are never sent to your browser. See the README for setup.</p></Section>

      <Section title="Sample data" id="sample" hint="Clearly-labelled sample viewing history to explore statistics and recommendations. Tagged ‘sample-data’.">
        <div className="flex flex-wrap gap-2"><Btn onClick={() => { void actions.loadSample(); toast('Sample data loaded'); }}>Load sample data</Btn><Btn variant="danger" disabled={!sampleCount} onClick={() => { void actions.clearSample(); toast('Sample data removed'); }}>Remove sample data ({sampleCount})</Btn></div></Section>

      <Section title="Danger zone" id="danger"><Btn variant="danger" onClick={() => { if (confirm('Delete ALL local CinemaHub data (library, history, rankings, settings)? Download a backup first. This cannot be undone.')) void actions.resetAll().then(() => toast('All local data deleted')); }}>Delete all local data</Btn></Section>

      <Section title="About & attribution" id="about"><Card className="space-y-1 text-xs text-muted"><p>This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability data provided by JustWatch via TMDB. TV data from TVmaze.com (CC BY-SA 4.0). Awards from Wikidata (CC0). Ratings via OMDb.</p><p>IMDb, Letterboxd and JustWatch are not scraped. Use their official export features and import the files here.</p><p>CinemaHub 0.1 · local-first · your data stays on this device.</p></Card></Section>
    </>
  );
}
