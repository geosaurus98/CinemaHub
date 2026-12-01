'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildDemoTv } from '@/data/demoTv';
import { DEMO_COLLECTIONS, DEMO_FILMS } from '@/data/demoFilms';
import { createBackup, getDb, kvGet, kvSet, restoreBackup, type Backup, type RestoreResult } from '@/db/db';
import { Catalog } from '@/lib/catalog';
import { normaliseLayout } from '@/lib/dashboard';
import { nzDateKey } from '@/lib/dates';
import { markEpisodes, progressId } from '@/lib/episodes';
import { applyImport, type ImportOutcome } from '@/lib/importers';
import { addView, newEntry, newId, removeView, setRating, toggleList } from '@/lib/library';
import { buildSampleLibrary, SAMPLE_TAG } from '@/lib/sample';
import { DEFAULT_SETTINGS, type Availability, type Collection, type Episode, type EpisodeProgress, type Feedback, type FeedbackKind, type LibraryEntry, type ListKey, type Settings, type Title, type View } from '@/lib/types';
import { Shell } from './Shell';
import { ToastHost } from './ui';

export interface Actions {
  entry(id: string): LibraryEntry | undefined;
  update(titleId: string, fn: (e: LibraryEntry) => LibraryEntry): Promise<void>;
  setList(titleId: string, list: ListKey, on?: boolean): Promise<void>;
  rate(titleId: string, rating: number | null): Promise<void>;
  logView(titleId: string, v?: Partial<View>): Promise<void>;
  deleteView(titleId: string, viewId: string): Promise<void>;
  removeEntry(titleId: string): Promise<void>;
  markEpisodes(title: Title, eps: Episode[], watched: boolean, date?: string | null): Promise<void>;
  feedback(titleId: string, kind: FeedbackKind | null): Promise<void>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  cacheTitle(t: Title): Promise<void>;
  importOutcome(o: ImportOutcome): Promise<void>;
  loadSample(): Promise<void>;
  clearSample(): Promise<void>;
  backup(): Promise<Backup>;
  restore(json: unknown, mode: 'replace' | 'merge'): Promise<RestoreResult>;
  resetAll(): Promise<void>;
}

export interface AppState {
  ready: boolean; today: string; catalog: Catalog;
  entries: LibraryEntry[]; entryMap: Map<string, LibraryEntry>; progress: EpisodeProgress[]; feedback: Feedback[];
  settings: Settings; availability: Map<string, Availability>;
  providers: { region: string; configured: Record<string, boolean> } | null;
  actions: Actions;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => { const c = useContext(Ctx); if (!c) throw new Error('useApp must be used inside <Providers>'); return c; };

/** Persisted key/value state (rankings, game stats, group sessions) with live updates. */
export function useKv<T>(key: string, fallback: T): [T, (v: T | ((p: T) => T)) => Promise<void>, boolean] {
  const row = useLiveQuery(() => getDb().kv.get(key).then((r) => ({ v: r?.value as T | undefined })), [key]);
  const value = row?.v === undefined ? fallback : row.v;
  const ref = useRef(value); ref.current = value;
  const set = useCallback(async (v: T | ((p: T) => T)) => { const next = typeof v === 'function' ? (v as (p: T) => T)(ref.current) : v; await kvSet(getDb(), key, next); }, [key]);
  return [value, set, row !== undefined];
}

export function Providers({ children }: { children: ReactNode }) {
  const db = typeof window === 'undefined' ? null : getDb();
  const [today, setToday] = useState(() => nzDateKey());
  const [providers, setProviders] = useState<AppState['providers']>(null);

  const entries = useLiveQuery(() => getDb().library.toArray(), []);
  const progress = useLiveQuery(() => getDb().episodes.toArray(), []);
  const fbs = useLiveQuery(() => getDb().feedback.toArray(), []);
  const cached = useLiveQuery(() => getDb().titles.toArray(), []);
  const avail = useLiveQuery(() => getDb().availability.toArray(), []);
  const stored = useLiveQuery(() => getDb().kv.get('settings').then((r) => ({ v: r?.value as Partial<Settings> | undefined })), []);

  const settings: Settings = useMemo(() => {
    const s = { ...DEFAULT_SETTINGS, ...(stored?.v ?? {}), prefs: { ...DEFAULT_SETTINGS.prefs, ...(stored?.v?.prefs ?? {}) } };
    return { ...s, dashboard: normaliseLayout(stored?.v?.dashboard) };
  }, [stored]);

  const ready = !!(entries && progress && fbs && cached && avail && stored);

  // keep "today" correct across midnight (Pacific/Auckland) for long-lived tabs/PWAs
  useEffect(() => { const t = setInterval(() => setToday((p) => { const n = nzDateKey(); return n === p ? p : n; }), 60_000); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!db) return;
    try { localStorage.setItem('cinemahub-theme', settings.theme); } catch { /* storage may be unavailable */ }
    const apply = () => { const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; };
    apply();
    const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme, db]);

  useEffect(() => {
    fetch('/api/providers').then((r) => r.json()).then((j: { region: string; providers: { id: string; configured: boolean }[] }) =>
      setProviders({ region: j.region, configured: Object.fromEntries(j.providers.map((p) => [p.id, p.configured])) })).catch(() => setProviders(null));
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  const entryMap = useMemo(() => new Map((entries ?? []).map((e) => [e.titleId, e])), [entries]);

  const catalog = useMemo(() => {
    const demo = [...DEMO_FILMS, ...buildDemoTv(today)];
    const referenced = new Set((entries ?? []).map((e) => e.titleId));
    const all = new Map<string, Title>();
    for (const t of demo) if (settings.useDemo || referenced.has(t.id)) all.set(t.id, t);
    for (const t of cached ?? []) all.set(t.id, t);
    const cols = new Map<string, Collection>(DEMO_COLLECTIONS.map((c) => [c.id, c]));
    for (const t of all.values()) {
      if (t.collectionId && !cols.has(t.collectionId)) {
        const name = t.provenance.ids.seriesName ?? t.provenance.ids.collectionName;
        if (name) cols.set(t.collectionId, { id: t.collectionId, name });
      }
    }
    return new Catalog([...all.values()], [...cols.values()]);
  }, [cached, entries, settings.useDemo, today]);

  const availability = useMemo(() => new Map((avail ?? []).map((a) => [a.titleId, a])), [avail]);

  const actions: Actions = useMemo(() => {
    const d = () => getDb();
    const update: Actions['update'] = async (titleId, fn) => { const cur = (await d().library.get(titleId)) ?? newEntry(titleId); await d().library.put(fn(cur)); };
    return {
      entry: (id) => entryMap.get(id),
      update,
      setList: (id, list, on) => update(id, (e) => toggleList(e, list, on)),
      rate: (id, r) => update(id, (e) => setRating(e, r)),
      logView: (id, v) => update(id, (e) => addView(e, { id: newId(), ...v })),
      deleteView: (id, viewId) => update(id, (e) => removeView(e, viewId)),
      removeEntry: async (id) => { await d().library.delete(id); },
      markEpisodes: async (title, eps, watched, date) => {
        const existing = await d().episodes.where('titleId').equals(title.id).toArray();
        if (watched) {
          const add = markEpisodes(title.id, eps, date === undefined ? nzDateKey() : date, existing);
          await d().episodes.bulkPut(add);
          await update(title.id, (e) => (e.lists.includes('watching') || e.lists.includes('watched') ? e : toggleList(e, 'watching', true)));
        } else await d().episodes.bulkDelete(eps.map((e) => progressId(title.id, e.season, e.number)));
      },
      feedback: async (titleId, kind) => { if (kind) await d().feedback.put({ titleId, kind, at: new Date().toISOString() }); else await d().feedback.delete(titleId); },
      saveSettings: async (patch) => { const cur = await kvGet<Partial<Settings>>(d(), 'settings', {}); await kvSet(d(), 'settings', { ...cur, ...patch }); },
      cacheTitle: async (t) => { await d().titles.put(t); },
      importOutcome: async (o) => { await d().transaction('rw', [d().library, d().titles], async () => { await d().titles.bulkPut(o.stubs); await d().library.bulkPut(o.entries); }); },
      loadSample: async () => {
        const cat = new Catalog([...DEMO_FILMS, ...buildDemoTv(today)], DEMO_COLLECTIONS);
        const s = buildSampleLibrary(cat, today);
        const existing = new Set((await d().library.toArray()).map((e) => e.titleId));
        await d().library.bulkPut(s.entries.filter((e) => !existing.has(e.titleId)));
        await d().episodes.bulkPut(s.progress);
      },
      clearSample: async () => {
        const sample = (await d().library.toArray()).filter((e) => e.tags.includes(SAMPLE_TAG));
        const ids = sample.map((e) => e.titleId);
        await d().library.bulkDelete(ids);
        await d().episodes.where('titleId').anyOf(ids).delete();
      },
      backup: () => createBackup(d()),
      restore: (json, mode) => restoreBackup(d(), json, mode),
      resetAll: async () => { await Promise.all([d().library.clear(), d().episodes.clear(), d().feedback.clear(), d().titles.clear(), d().availability.clear(), d().kv.clear()]); },
    };
  }, [entryMap, today]);

  const value: AppState = { ready, today, catalog, entries: entries ?? [], entryMap, progress: progress ?? [], feedback: fbs ?? [], settings, availability, providers, actions };
  return (
    <Ctx.Provider value={value}>
      <Shell>{ready ? children : <div className="p-8 text-muted" role="status">Loading your library…</div>}</Shell>
      <ToastHost />
    </Ctx.Provider>
  );
}
