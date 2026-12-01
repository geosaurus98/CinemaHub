import { Catalog } from '@/lib/catalog';
import { DEMO_COLLECTIONS, DEMO_FILMS } from '@/data/demoFilms';
import { buildDemoTv } from '@/data/demoTv';
import { newEntry } from '@/lib/library';
import type { LibraryEntry } from '@/lib/types';

export const TODAY = '2026-12-01';
export const catalog = new Catalog([...DEMO_FILMS, ...buildDemoTv(TODAY)], DEMO_COLLECTIONS);

export const T = (slugId: string) => `demo:${slugId}`;

export function watchedEntry(slugId: string, opts: { rating?: number | null; dates?: (string | null)[]; lists?: LibraryEntry['lists']; service?: string } = {}): LibraryEntry {
  const dates = opts.dates ?? ['2026-01-10'];
  return {
    ...newEntry(T(slugId), new Date('2026-01-01T00:00:00Z')),
    lists: opts.lists ?? ['watched'],
    rating: opts.rating ?? null,
    views: dates.map((d, i) => ({ id: `${slugId}-${i}`, date: d, service: opts.service })),
  };
}
export const wantEntry = (slugId: string, priority = 0): LibraryEntry => ({ ...newEntry(T(slugId), new Date('2026-01-01T00:00:00Z')), lists: ['want'], priority });
