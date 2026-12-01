export type Rng = () => number;

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32). Used for daily games and reproducible tests. */
export function seeded(seed: number | string): Rng {
  let a = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const pick = <T>(arr: readonly T[], rng: Rng = Math.random): T | undefined => arr[Math.floor(rng() * arr.length)];

export function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rng: Rng = Math.random): T | undefined {
  const ws = items.map((i) => Math.max(0, weight(i)));
  const total = ws.reduce((a, b) => a + b, 0);
  if (!total) return pick(items, rng);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) { r -= ws[i]!; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}
