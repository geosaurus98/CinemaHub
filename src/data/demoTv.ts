import type { Episode, Season, Title } from '@/lib/types';
import { addDays } from '@/lib/dates';

/**
 * DEMONSTRATION TELEVISION. These series are entirely FICTIONAL (generated). They exist so that seasons, episode
 * progress, heatmaps and upcoming-episode features can be exercised without inventing data about real programmes.
 * Real series come from TVmaze / TMDB when a provider is configured.
 */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const ADJ = ['Quiet', 'Broken', 'Last', 'Silver', 'Hollow', 'Distant', 'Burning', 'Paper', 'Borrowed', 'Salt', 'Winter', 'Open'];
const NOUN = ['Tide', 'Signal', 'Promise', 'Harbour', 'Letter', 'Lantern', 'Border', 'Season', 'Witness', 'Crossing', 'Debt', 'Morning'];

function makeSeasons(seed: number, counts: number[], start: string, baseRating: number, weekly: boolean, runtime: number): Season[] {
  const r = rng(seed);
  let cursor = start;
  return counts.map((n, si) => {
    const arc = baseRating + (r() - 0.5) * 0.8;
    const episodes: Episode[] = Array.from({ length: n }, (_, i) => {
      const dip = i === 0 ? -0.2 : i === n - 1 ? 0.7 : i === Math.floor(n / 2) ? 0.5 : 0;
      const rating = Math.max(5.5, Math.min(9.8, Math.round((arc + dip + (r() - 0.5) * 1.1) * 10) / 10));
      const airDate = cursor;
      cursor = addDays(cursor, weekly ? 7 : 1);
      return {
        season: si + 1,
        number: i + 1,
        title: `The ${ADJ[Math.floor(r() * ADJ.length)]} ${NOUN[Math.floor(r() * NOUN.length)]}`,
        airDate,
        runtime,
        rating,
        ratingProvider: 'demo',
      };
    });
    cursor = addDays(cursor, 120);
    return { number: si + 1, episodes };
  });
}

/** Rating for future episodes is removed so "upcoming" episodes have no score yet. */
function stripFuture(seasons: Season[], today: string): Season[] {
  return seasons.map((s) => ({
    ...s,
    episodes: s.episodes.map((e) => (e.airDate && e.airDate > today ? { ...e, rating: undefined, ratingProvider: undefined } : e)),
  }));
}

export function buildDemoTv(today: string): Title[] {
  // Harbour Lights: season 3 is airing, so it has a genuine upcoming episode relative to `today`.
  const hlSeasons = makeSeasons(11, [8, 8, 8], addDays(today, -(7 * 8 + 120 + 7 * 8 + 120 + 7 * 3)), 8.0, true, 52);
  const base = (id: string, title: string, o: Partial<Title>): Title => ({
    id: `demo:${id}`, kind: 'tv', title, genres: [], countries: [], languages: ['en'], directors: [], writers: [], cast: [], companies: [],
    ratings: [], hue: 200, provenance: { source: 'demo', ids: {} }, ...o,
  });
  return [
    base('tv-harbour-lights', 'Harbour Lights (fictional demo)', {
      tvFormat: 'series', status: 'Returning Series', year: Number((hlSeasons[0]?.episodes[0]?.airDate ?? today).slice(0, 4)),
      genres: ['Drama', 'Mystery'], runtime: 52, countries: ['NZ'], hue: 190,
      overview: 'A fictional demo series about a coastal town whose lighthouse keeper disappears. Generated for demonstration only.',
      ratings: [{ provider: 'demo', score: 8.1, scale: 10 }],
      cast: [{ personId: 'p:demo-actor-a', name: 'Demo Actor A', character: 'Keeper' }, { personId: 'p:demo-actor-b', name: 'Demo Actor B', character: 'Harbourmaster' }],
      seasons: stripFuture(hlSeasons, today),
    }),
    base('tv-the-long-winter', 'The Long Winter (fictional demo miniseries)', {
      tvFormat: 'miniseries', status: 'Ended', year: 2022, genres: ['Drama', 'Thriller'], runtime: 58, countries: ['GB'], hue: 250,
      overview: 'A fictional five-part miniseries about an expedition trapped by ice. Generated for demonstration only.',
      ratings: [{ provider: 'demo', score: 8.4, scale: 10 }],
      seasons: stripFuture(makeSeasons(23, [5], '2022-06-05', 8.3, true, 58), today),
    }),
    base('tv-reef-and-ridge', 'Reef and Ridge (fictional demo documentary)', {
      tvFormat: 'documentary', status: 'Ended', year: 2023, genres: ['Documentary', 'Nature'], runtime: 48, countries: ['NZ'], hue: 160,
      overview: 'A fictional six-part nature documentary from reef to mountain top. Generated for demonstration only.',
      ratings: [{ provider: 'demo', score: 7.9, scale: 10 }],
      seasons: stripFuture(makeSeasons(37, [6], '2023-03-12', 7.9, true, 48), today),
    }),
  ];
}
