'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { primaryRating, PROVIDER_LABELS } from '@/lib/catalog';
import { isWatched } from '@/lib/library';
import { LIST_KEYS, LIST_LABELS, type ListKey, type Title } from '@/lib/types';
import { useApp } from './Providers';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const titleHref = (t: Pick<Title, 'id' | 'kind'>) => `/${t.kind === 'tv' ? 'tv' : 'movies'}/${encodeURIComponent(t.id)}`;
export const personHref = (id: string) => `/people/${encodeURIComponent(id)}`;

// ───── toast ─────
type ToastMsg = { id: number; text: string; tone: 'ok' | 'error' };
let listeners: ((m: ToastMsg) => void)[] = [];
let nextId = 1;
export function toast(text: string, tone: ToastMsg['tone'] = 'ok') { const m = { id: nextId++, text, tone }; listeners.forEach((l) => l(m)); }
export function ToastHost() {
  const [msgs, setMsgs] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const l = (m: ToastMsg) => { setMsgs((p) => [...p, m]); setTimeout(() => setMsgs((p) => p.filter((x) => x.id !== m.id)), 4000); };
    listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l); };
  }, []);
  return (
    <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2 lg:bottom-6" role="status" aria-live="polite">
      {msgs.map((m) => <div key={m.id} className={cx('rounded-lg border px-4 py-2 text-sm shadow-lg', m.tone === 'error' ? 'border-bad bg-raised text-bad' : 'border-line bg-raised text-fg')}>{m.text}</div>)}
    </div>
  );
}

// ───── primitives ─────
export function Btn({ variant = 'default', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger' }) {
  return <button {...p} className={cx('inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
    variant === 'primary' && 'bg-accent text-accent-fg hover:opacity-90', variant === 'default' && 'border border-line bg-raised hover:bg-sunken',
    variant === 'ghost' && 'hover:bg-sunken', variant === 'danger' && 'border border-bad text-bad hover:bg-sunken', className)} />;
}

export function Chip({ active, children, onClick, className, ...rest }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  return <button type="button" aria-pressed={active} onClick={onClick} {...rest} className={cx('rounded-full border px-3 py-1 text-xs font-medium transition-colors', active ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-raised text-fg hover:bg-sunken', className)}>{children}</button>;
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'accent' | 'good' | 'muted' }) {
  return <span className={cx('inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold', tone === 'accent' && 'bg-accent-soft text-accent', tone === 'good' && 'bg-good/15 text-good', tone === 'muted' && 'bg-sunken text-muted', tone === 'default' && 'bg-sunken text-fg')}>{children}</span>;
}

export function Section({ title, action, children, id, hint }: { title: string; action?: ReactNode; children: ReactNode; id?: string; hint?: string }) {
  return (
    <section id={id} className="mb-8" aria-labelledby={id ? `${id}-h` : undefined}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div><h2 id={id ? `${id}-h` : undefined} className="font-display text-xl font-semibold tracking-tight">{title}</h2>{hint && <p className="text-xs text-muted">{hint}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>{sub && <p className="mt-1 text-sm text-muted">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-raised/50 p-6 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-raised p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 font-display text-3xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('rounded-xl border border-line bg-raised p-4', className)}>{children}</div>;

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block text-sm"><span className="mb-1 block text-xs font-medium text-muted">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}</label>;
}
export const inputCls = 'w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm placeholder:text-muted';

// ───── artwork ─────
export function Poster({ title, className, priority }: { title: Pick<Title, 'title' | 'poster' | 'hue' | 'year' | 'kind'>; className?: string; priority?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (title.poster && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={title.poster} alt={`Poster for ${title.title}`} loading={priority ? 'eager' : 'lazy'} onError={() => setBroken(true)} className={cx('aspect-[2/3] w-full rounded-lg object-cover', className)} />;
  }
  const initials = title.title.replace(/\(.*?\)/g, '').split(/\s+/).filter((w) => /^[\p{L}\d]/u.test(w)).slice(0, 3).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <div role="img" aria-label={`Generated artwork for ${title.title}`} style={{ ['--h' as string]: title.hue }} className={cx('poster-art flex aspect-[2/3] w-full flex-col justify-between rounded-lg p-3 text-white', className)}>
      <span className="z-10 font-display text-4xl font-bold opacity-80">{initials}</span>
      <span className="z-10 font-display text-sm font-semibold leading-tight drop-shadow">{title.title.replace(/\s*\(.*?\)$/, '')}<span className="block text-[10px] font-normal opacity-75">{title.year ?? ''}{title.kind === 'tv' ? ' · TV' : ''}</span></span>
    </div>
  );
}

export function RatingBadge({ title }: { title: Title }) {
  const r = primaryRating(title);
  if (!r) return null;
  return <span title={`${PROVIDER_LABELS[r.provider] ?? r.provider}: ${r.score}/${r.scale}`} className="rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">★ {r.scale === 10 ? r.score.toFixed(1) : `${r.score}%`}</span>;
}

export function TitleCard({ title, footer, compact }: { title: Title; footer?: ReactNode; compact?: boolean }) {
  const { entryMap } = useApp();
  const e = entryMap.get(title.id);
  return (
    <div className={cx('group', compact ? 'w-32' : 'w-full')}>
      <Link href={titleHref(title)} className="block" aria-label={`${title.title}${title.year ? ` (${title.year})` : ''}`}>
        <div className="relative overflow-hidden rounded-lg transition-transform group-hover:-translate-y-0.5">
          <Poster title={title} />
          <div className="absolute left-1.5 top-1.5"><RatingBadge title={title} /></div>
          {isWatched(e) && <span className="absolute right-1.5 top-1.5 rounded-full bg-good px-1.5 py-0.5 text-[10px] font-bold text-white" aria-label="Watched">✓</span>}
          {e?.rating != null && <span className="absolute bottom-1.5 right-1.5 rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-accent-fg" title="Your rating">{e.rating}</span>}
        </div>
        <div className="mt-1.5 line-clamp-2 text-sm font-medium leading-tight">{title.title.replace(/\s*\(fictional demo.*?\)$/, '')}</div>
        <div className="text-xs text-muted">{title.year ?? '—'}{title.runtime ? ` · ${title.runtime} min` : ''}</div>
      </Link>
      {footer}
    </div>
  );
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">{children}</div>;
}

// ───── personal controls ─────
export function RatingInput({ value, onChange, label = 'Your rating' }: { value: number | null; onChange: (v: number | null) => void; label?: string }) {
  // Local state keeps the slider responsive while the (async) database write catches up; the write is debounced so
  // rapid key presses or drags never get overwritten by a stale echo of an earlier value.
  const [local, setLocal] = useState<number | null>(value);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { if (!dirty.current) setLocal(value); }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const commit = (v: number | null, immediate = false) => {
    dirty.current = true; setLocal(v); clearTimeout(timer.current);
    const flush = () => { onChange(v); dirty.current = false; };
    if (immediate) flush(); else timer.current = setTimeout(flush, 250);
  };
  return (
    <div className="flex items-center gap-3">
      <label className="flex flex-1 items-center gap-3 text-sm">
        <span className="w-24 shrink-0 text-xs font-medium text-muted">{label}</span>
        <input type="range" min={0} max={10} step={0.5} value={local ?? 0} onChange={(e) => commit(Number(e.target.value) || null)} className="flex-1 accent-[var(--accent)]" aria-valuetext={local == null ? 'not rated' : `${local} out of 10`} />
      </label>
      <span className="w-10 text-right font-display text-lg font-semibold tabular-nums">{local ?? '—'}</span>
      {local != null && <button type="button" className="text-xs text-muted underline" onClick={() => commit(null, true)}>Clear</button>}
    </div>
  );
}

export function ListButtons({ titleId, lists = LIST_KEYS }: { titleId: string; lists?: readonly ListKey[] }) {
  const { entryMap, actions } = useApp();
  const e = entryMap.get(titleId);
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lists">
      {lists.map((l) => <Chip key={l} active={!!e?.lists.includes(l)} onClick={() => actions.setList(titleId, l)}>{LIST_LABELS[l]}</Chip>)}
    </div>
  );
}

export function Pager<T>({ items, size = 48, children }: { items: T[]; size?: number; children: (page: T[]) => ReactNode }) {
  const [n, setN] = useState(size);
  useEffect(() => setN(size), [items, size]);
  return <>{children(items.slice(0, n))}{items.length > n && <div className="mt-4 text-center"><Btn onClick={() => setN(n + size)}>Show more ({items.length - n} remaining)</Btn></div>}</>;
}

export function Tabs({ tabs, current }: { tabs: { href: string; label: string }[]; current: string }) {
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Section">
      {tabs.map((t) => <Link key={t.href} href={t.href} aria-current={current === t.href ? 'page' : undefined} className={cx('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium', current === t.href ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg')}>{t.label}</Link>)}
    </nav>
  );
}

export function DemoNotice() {
  const { settings, catalog } = useApp();
  if (!settings.useDemo) return null;
  const demo = catalog.titles.filter((t) => t.provenance.source === 'demo').length;
  return <p className="mb-4 rounded-lg border border-line bg-accent-soft px-3 py-2 text-xs text-fg">Demonstration catalogue: {demo} titles with hand-entered basics and <strong>illustrative</strong> scores. Connect TMDB in Settings for real data.</p>;
}
