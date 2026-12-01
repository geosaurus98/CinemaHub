'use client';

import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { NetLink, NetNode } from '@/lib/graph';
import type { Heatmap } from '@/lib/episodes';
import { epKey } from '@/lib/episodes';
import { cx } from './ui';

const axis = { fontSize: 11, fill: 'var(--muted)' };
const tip = { contentStyle: { background: 'var(--bg-raised)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 }, labelStyle: { color: 'var(--fg)' }, itemStyle: { color: 'var(--fg)' } };

export function Bars({ data, x, y, label, horizontal, height = 220, color = 'var(--accent)' }: { data: Record<string, string | number>[]; x: string; y: string; label?: string; horizontal?: boolean; height?: number; color?: string }) {
  if (!data.length) return <p className="py-6 text-center text-sm text-muted">No data yet.</p>;
  const h = horizontal ? Math.max(height, data.length * 28 + 20) : height;
  return (
    <div role="img" aria-label={label ?? `${y} by ${x}`} style={{ height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 8 : -12, right: 12, top: 4, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={!horizontal} horizontal={!!horizontal ? false : true} />
          {horizontal ? <><XAxis type="number" tick={axis} allowDecimals={false} /><YAxis type="category" dataKey={x} tick={axis} width={110} interval={0} /></> : <><XAxis dataKey={x} tick={axis} interval="preserveStartEnd" /><YAxis tick={axis} allowDecimals={false} /></>}
          <Tooltip {...tip} cursor={{ fill: 'var(--bg-sunken)' }} />
          <Bar dataKey={y} fill={color} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Trend({ data, x, y, label, height = 200 }: { data: Record<string, string | number>[]; x: string; y: string; label?: string; height?: number }) {
  if (data.length < 2) return <p className="py-6 text-center text-sm text-muted">Needs at least two months of dated viewings.</p>;
  return (
    <div role="img" aria-label={label ?? `${y} over time`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: -12, right: 12, top: 4, bottom: 0 }}>
          <defs><linearGradient id={`g-${y}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.5} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} /></linearGradient></defs>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={x} tick={axis} interval="preserveStartEnd" /><YAxis tick={axis} allowDecimals={false} />
          <Tooltip {...tip} />
          <Area type="monotone" dataKey={y} stroke="var(--accent)" strokeWidth={2} fill={`url(#g-${y})`} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Episode rating heatmap: rows = seasons, columns = episodes. Colour intensity is relative to this series; numbers are always shown (not colour-only). */
export function EpisodeHeatmap({ map, watched, onPick, selected }: { map: Heatmap; watched: Set<string>; onPick?: (season: number, episode: number) => void; selected?: string }) {
  if (!map.cells.length) return null;
  const bySeason = new Map<number, typeof map.cells>();
  map.cells.forEach((c) => bySeason.set(c.season, [...(bySeason.get(c.season) ?? []), c]));
  const hasRatings = map.cells.some((c) => c.tone !== null);
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-1 text-xs" aria-label="Episode ratings by season">
          <thead><tr><th className="w-10" />{Array.from({ length: map.maxEpisodes }, (_, i) => <th key={i} className="min-w-9 font-medium text-muted">{i + 1}</th>)}<th className="pl-2 text-left font-medium text-muted">Avg</th></tr></thead>
          <tbody>
            {[...bySeason.entries()].map(([s, cells]) => (
              <tr key={s}>
                <th scope="row" className="pr-2 text-right font-medium text-muted">S{s}</th>
                {Array.from({ length: map.maxEpisodes }, (_, i) => {
                  const c = cells.find((x) => x.episode === i + 1);
                  if (!c) return <td key={i} />;
                  const tone = c.tone;
                  const isW = watched.has(epKey(c.season, c.episode));
                  return (
                    <td key={i}>
                      <button type="button" onClick={() => onPick?.(c.season, c.episode)} title={`S${c.season}E${c.episode} · ${c.title}${c.rating != null ? ` · ${c.rating.toFixed(1)}` : ' · not yet rated'}${c.airDate ? ` · ${c.airDate}` : ''}`}
                        aria-label={`Season ${c.season} episode ${c.episode}, ${c.title}, ${c.rating != null ? `rated ${c.rating.toFixed(1)}` : 'no rating'}${isW ? ', watched' : ''}`}
                        style={tone === null ? undefined : { background: `color-mix(in srgb, var(--accent) ${Math.round(18 + tone * 82)}%, var(--bg-sunken))`, color: tone > 0.55 ? 'var(--accent-fg)' : 'var(--fg)' }}
                        className={cx('relative h-9 w-9 rounded-md border text-[11px] font-semibold tabular-nums', tone === null ? 'border-dashed border-line text-muted' : 'border-transparent', selected === epKey(c.season, c.episode) && 'ring-2 ring-[var(--focus)]')}>
                        {c.rating != null ? c.rating.toFixed(1) : '·'}
                        {isW && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-good px-[3px] text-[8px] leading-3 text-white" aria-hidden="true">✓</span>}
                      </button>
                    </td>
                  );
                })}
                <td className="pl-2 tabular-nums text-muted">{map.seasonAverages.find((a) => a.season === s)?.average?.toFixed(2) ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasRatings && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1">Weakest <span className="inline-block h-3 w-24 rounded" style={{ background: 'linear-gradient(to right, color-mix(in srgb, var(--accent) 18%, var(--bg-sunken)), var(--accent))' }} /> Strongest ({map.min.toFixed(1)}–{map.max.toFixed(1)})</span>
          <span>Shading is relative to this series. Dashed = no rating yet. ✓ = watched.</span>
        </div>
      )}
    </div>
  );
}

// ───── force-directed collaboration network ─────
type SimNode = NetNode & SimulationNodeDatum;
type SimLink = SimulationLinkDatum<SimNode>;

export function ForceGraph({ nodes, links, centerId, onSelect, height = 460 }: { nodes: NetNode[]; links: NetLink[]; centerId?: string; onSelect?: (n: NetNode) => void; height?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: height });
  const [tick, setTick] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const sim = useMemo(() => ({ nodes: nodes.map((n) => ({ ...n })) as SimNode[], links: links.map((l) => ({ ...l })) as unknown as SimLink[] }), [nodes, links]);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 800, h: height }));
    ro.observe(el); setSize({ w: el.clientWidth || 800, h: height });
    return () => ro.disconnect();
  }, [height]);

  useEffect(() => {
    const s = forceSimulation<SimNode>(sim.nodes)
      .force('link', forceLink<SimNode, SimLink>(sim.links).id((d) => d.id).distance(62).strength(0.7))
      .force('charge', forceManyBody().strength(-170))
      .force('collide', forceCollide(16))
      .force('center', forceCenter(size.w / 2, size.h / 2))
      .alphaDecay(0.04);
    let raf = 0;
    s.on('tick', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setTick((t) => t + 1)); });
    return () => { s.stop(); cancelAnimationFrame(raf); };
  }, [sim, size.w, size.h]);
  void tick;

  const neighbours = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const l of sim.links as unknown as { source: SimNode | string; target: SimNode | string }[]) {
      const a = typeof l.source === 'string' ? l.source : l.source.id, b = typeof l.target === 'string' ? l.target : l.target.id;
      m.set(a, (m.get(a) ?? new Set()).add(b)); m.set(b, (m.get(b) ?? new Set()).add(a));
    }
    return m;
  }, [sim]);

  if (!nodes.length) return <p className="py-8 text-center text-sm text-muted">No connections to show.</p>;
  const focus = hover ? new Set([hover, ...(neighbours.get(hover) ?? [])]) : null;
  return (
    <div ref={wrap} className="w-full overflow-hidden rounded-xl border border-line bg-sunken" style={{ height }}>
      <svg width={size.w} height={size.h} role="group" aria-label="Collaboration network. Use the list below for a keyboard-accessible version.">
        <g stroke="var(--line)" strokeWidth={1.2}>
          {(sim.links as unknown as { source: SimNode; target: SimNode }[]).map((l, i) => l.source.x != null && <line key={i} x1={l.source.x} y1={l.source.y} x2={l.target.x} y2={l.target.y} opacity={focus && !(focus.has(l.source.id) && focus.has(l.target.id)) ? 0.15 : 0.9} />)}
        </g>
        {sim.nodes.map((n) => n.x != null && (
          <g key={n.id} transform={`translate(${n.x},${n.y})`} opacity={focus && !focus.has(n.id) ? 0.25 : 1} style={{ cursor: 'pointer' }} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(n)}>
            {n.type === 'person'
              ? <circle r={n.id === centerId ? 12 : 8} fill={n.id === centerId ? 'var(--accent)' : 'var(--bg-raised)'} stroke="var(--accent)" strokeWidth={2} />
              : <rect x={-7} y={-9} width={14} height={18} rx={2} fill={n.watched ? 'var(--good)' : 'var(--fg)'} opacity={n.watched ? 1 : 0.55} />}
            <text y={n.type === 'person' ? 22 : 24} textAnchor="middle" fontSize={10} fill="var(--fg)" style={{ paintOrder: 'stroke', stroke: 'var(--bg-sunken)', strokeWidth: 3 }}>{n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
