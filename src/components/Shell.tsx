'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from './Providers';
import { cx, personHref, Poster, titleHref } from './ui';

export const NAV = [
  { href: '/', label: 'Home', key: 'h', icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { href: '/discover', label: 'Discover', key: 'd', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4 6l-2 6-6 2 2-6z' },
  { href: '/movies', label: 'Movies', key: 'm', icon: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4' },
  { href: '/tv', label: 'TV', key: 't', icon: 'M3 6h18v12H3zM8 21h8M12 18v3' },
  { href: '/people', label: 'People', key: 'p', icon: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0' },
  { href: '/library', label: 'My Library', key: 'l', icon: 'M5 3h14v18l-7-4-7 4z' },
  { href: '/stats', label: 'Statistics', key: 's', icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2' },
  { href: '/games', label: 'Games', key: 'g', icon: 'M6 8h12a4 4 0 0 1 4 4v2a3 3 0 0 1-5 2l-1-2H8l-1 2a3 3 0 0 1-5-2v-2a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3' },
  { href: '/settings', label: 'Settings', key: ',', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 .5-1.5-1L15 4h-4l-.5 2.5-1.5 1L7 7 5 11l2 1v2l-2 1 2 4 2-.5 1.5 1L11 22h4l.5-2.5 1.5-1 2 .5 2-4-2-1z' },
] as const;

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

const isActive = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));

function SearchBox({ inputRef }: { inputRef: React.RefObject<HTMLInputElement | null> }) {
  const { catalog } = useApp();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const res = useMemo(() => (q.trim().length >= 2 ? { titles: catalog.search(q, 6), people: catalog.searchPeople(q, 3) } : null), [q, catalog]);
  return (
    <div className="relative w-full max-w-md" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} type="search" placeholder="Search films, TV, people   ( / )" aria-label="Search"
        onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) { router.push(`/discover?q=${encodeURIComponent(q.trim())}`); setOpen(false); } if (e.key === 'Escape') { setOpen(false); (e.target as HTMLElement).blur(); } }}
        className="w-full rounded-full border border-line bg-raised px-4 py-2 text-sm placeholder:text-muted" />
      {open && res && (res.titles.length > 0 || res.people.length > 0) && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-[70vh] overflow-auto rounded-xl border border-line bg-raised p-1 shadow-xl" role="listbox">
          {res.titles.map((t) => (
            <Link key={t.id} href={titleHref(t)} onClick={() => { setOpen(false); setQ(''); }} className="flex items-center gap-3 rounded-lg p-2 hover:bg-sunken">
              <div className="w-8 shrink-0"><Poster title={t} /></div>
              <div className="min-w-0"><div className="truncate text-sm font-medium">{t.title}</div><div className="text-xs text-muted">{t.year ?? '—'} · {t.kind === 'tv' ? 'TV' : 'Film'}{t.directors[0] ? ` · ${t.directors[0].name}` : ''}</div></div>
            </Link>
          ))}
          {res.people.map((p) => <Link key={p.id} href={personHref(p.id)} onClick={() => { setOpen(false); setQ(''); }} className="block rounded-lg p-2 text-sm hover:bg-sunken">👤 {p.name} <span className="text-xs text-muted">{p.roles.length} credits</span></Link>)}
          <Link href={`/discover?q=${encodeURIComponent(q)}`} onClick={() => setOpen(false)} className="block rounded-lg p-2 text-center text-xs text-accent hover:bg-sunken">All results & filters →</Link>
        </div>
      )}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { settings, actions, providers } = useApp();
  const searchRef = useRef<HTMLInputElement>(null);
  const [more, setMore] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => { setMore(false); }, [pathname]);

  // Desktop keyboard shortcuts: "/" search, "g" then a letter to navigate, "?" help.
  useEffect(() => {
    let pending = false, timer: ReturnType<typeof setTimeout>;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.matches('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); return; }
      if (e.key === '?') { setHelp((h) => !h); return; }
      if (e.key === 'Escape') { setHelp(false); return; }
      if (pending) { pending = false; clearTimeout(timer); const n = NAV.find((x) => x.key === e.key.toLowerCase()); if (n) { e.preventDefault(); router.push(n.href); } return; }
      if (e.key === 'g') { pending = true; timer = setTimeout(() => (pending = false), 1200); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(timer); };
  }, [router]);

  const primary = NAV.slice(0, 3).concat(NAV[5]!);
  const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="min-h-dvh lg:pl-56">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-line bg-sunken p-4 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><span className="text-accent">▶</span> CinemaHub</Link>
        <nav className="flex flex-1 flex-col gap-0.5" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? 'page' : undefined}
              className={cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive(pathname, n.href) ? 'bg-raised text-accent shadow-sm' : 'text-muted hover:bg-raised hover:text-fg')}>
              <Icon d={n.icon} />{n.label}<kbd className="ml-auto hidden text-[10px] text-muted xl:block">g {n.key}</kbd>
            </Link>
          ))}
        </nav>
        <button onClick={() => setHelp(true)} className="rounded-lg px-3 py-2 text-left text-xs text-muted hover:bg-raised">Keyboard shortcuts <kbd>?</kbd></button>
      </aside>

      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-bg/90 px-4 py-2.5 backdrop-blur">
        <Link href="/" className="font-display text-lg font-bold lg:hidden"><span className="text-accent">▶</span> CinemaHub</Link>
        <div className="flex flex-1 justify-center lg:justify-start"><SearchBox inputRef={searchRef} /></div>
        {providers && !providers.configured.tmdb && <Link href="/settings#data" className="hidden rounded-full bg-accent-soft px-3 py-1 text-xs text-accent sm:block">Demo data</Link>}
        <button onClick={() => actions.saveSettings({ theme: nextTheme })} aria-label={`Switch to ${nextTheme} mode`} className="rounded-full border border-line bg-raised p-2 hover:bg-sunken">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={settings.theme === 'dark' ? 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' : 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z'} /></svg>
        </button>
      </header>

      <main id="main" className="mx-auto max-w-[1400px] px-4 pb-28 pt-6 lg:px-8 lg:pb-12">{children}</main>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-bg/95 backdrop-blur lg:hidden" aria-label="Primary">
        {primary.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? 'page' : undefined} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px]', isActive(pathname, n.href) ? 'text-accent' : 'text-muted')}><Icon d={n.icon} />{n.label === 'My Library' ? 'Library' : n.label}</Link>
        ))}
        <button onClick={() => setMore((m) => !m)} aria-expanded={more} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px]', more ? 'text-accent' : 'text-muted')}><Icon d="M4 6h16M4 12h16M4 18h16" />More</button>
      </nav>
      {more && (
        <div className="safe-bottom fixed inset-x-0 bottom-14 z-30 grid grid-cols-4 gap-1 border-t border-line bg-raised p-3 shadow-2xl lg:hidden">
          {[NAV[1]!, NAV[4]!, NAV[6]!, NAV[7]!, NAV[8]!].map((n) => <Link key={n.href} href={n.href} className="flex flex-col items-center gap-1 rounded-lg p-2 text-xs hover:bg-sunken"><Icon d={n.icon} />{n.label}</Link>)}
        </div>
      )}

      {help && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={() => setHelp(false)}>
          <div className="w-full max-w-sm rounded-xl border border-line bg-raised p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 font-display text-lg font-semibold">Keyboard shortcuts</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt><kbd>/</kbd></dt><dd>Focus search</dd>
              {NAV.map((n) => [<dt key={n.key}><kbd>g</kbd> <kbd>{n.key}</kbd></dt>, <dd key={n.key + 'd'}>Go to {n.label}</dd>])}
              <dt><kbd>?</kbd></dt><dd>Show / hide this help</dd><dt><kbd>Esc</kbd></dt><dd>Close</dd>
            </dl>
            <button className="mt-4 w-full rounded-lg border border-line py-2 text-sm hover:bg-sunken" onClick={() => setHelp(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
