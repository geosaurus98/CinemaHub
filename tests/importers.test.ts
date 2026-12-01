import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/lib/csv';
import { applyImport, detectFormat, normaliseDate, parseImport, splitSpaceGenres } from '@/lib/importers';
import { exportCsv } from '@/lib/library';
import { matchTitle } from '@/lib/matching';
import { catalog } from './helpers';

// Synthetic rows in the exact shapes of the user's existing tools (no real personal data).
const MANAGER_JSON = JSON.stringify([
  { id: 1, title: 'The Godfather', year: 1972, rating: null, genres: ['Crime', 'Drama'], series: 'The Godfather', watched: true },
  { id: 2, title: 'Spirited Away', year: 2001, rating: 9.5, genres: ['Animated', 'Fantasy', 'Kids and Family'], series: null, watched: false },
  { id: 3, title: 'Unknown Local Film', year: 2011, rating: null, genres: ['Comedy'], series: 'Local Saga', watched: true, tags: ['Mates'] },
]);
const MANAGER_CSV = 'title,year,rating,genres,series,watched\nAlien,1979,9.0,"Sci-Fi|Horror",Alien,true\nParasite,2019,8.6,"Thriller|Drama",,yes\nBad Row,abc,,Drama,,false\n';
const MOVIES_PY = 'Title,Year,Rating,Genres,Series,Watched\n10 Cloverfield Lane,2016,PG - 13,Drama Mystery Fantasy,,\nGhostbusters,1984,PG,Comedy Fantasy,,Yes\nUp,2009,PG,Animated Kids and Family Comedy,,Yes\n';
const ENRICHED = 'Title,Year,Watched Date,My Rating (/10),Rewatch Count,Director(s),Genres,Runtime (min),Country,Language,Where Watched,Owned (Y/N),Format (DVD/BD/Digital),Collection/Series,Series Order,Tags,Notes,IMDb ID,TMDb ID\nJaws,1975,12/03/2023,9,2,Steven Spielberg,"Thriller, Adventure",124,US,en,Neon,Y,BD,,,classic,"Great, tense",tt0073195,578\n';
const LB_DIARY = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-03-02,Whiplash,2014,https://boxd.it/x,4.5,,drumming,2024-03-01\n2024-03-09,Whiplash,2014,https://boxd.it/x,4,Yes,,2024-03-08\n';
const LB_WATCHLIST = 'Date,Name,Year,Letterboxd URI\n2024-01-01,Oldboy,2003,https://boxd.it/y\n';
const IMDB = 'Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\ntt0816692,10,2024-05-05,Interstellar,Interstellar,u,movie,8.7,169,2014,"Adventure, Drama, Sci-Fi",1,2014-11-05,Christopher Nolan\ntt9999999,8,2024-05-06,Some Episode,,u,tvEpisode,7,45,2020,Drama,1,,\n';

describe('csv', () => {
  it('handles quotes, commas, CRLF, BOM and embedded newlines', () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","line1\nline2"\r\n"he said ""hi""",z\r\n');
    expect(rows).toEqual([['a', 'b'], ['x, y', 'line1\nline2'], ['he said "hi"', 'z']]);
  });
  it('neutralises spreadsheet formulas on export but leaves numbers alone', () => {
    expect(toCsv(['a'], [['=SUM(A1)'], ['-5'], ['ok']])).toBe("a\r\n'=SUM(A1)\r\n-5\r\nok\r\n");
  });
});

describe('format detection', () => {
  it.each([
    ['movies.json', MANAGER_JSON, 'movie-manager-json'],
    ['test_movies.csv', MANAGER_CSV, 'movie-manager-csv'],
    ['movie_data.csv', MOVIES_PY, 'movies-py-csv'],
    ['Movie_List.csv', ENRICHED, 'movies-enriched-csv'],
    ['diary.csv', LB_DIARY, 'letterboxd-diary'],
    ['watchlist.csv', LB_WATCHLIST, 'letterboxd-watchlist'],
    ['ratings.csv', IMDB, 'imdb-ratings'],
  ])('%s', (name, text, expected) => expect(detectFormat(name, text)).toBe(expected));
  it('reports unrecognised files', () => expect(parseImport('x.csv', 'foo,bar\n1,2').format).toBe('unknown'));
  it('does not throw on malformed JSON', () => expect(parseImport('movies.json', '[{"title": ').records).toEqual([]));
});

describe('movie_manager import', () => {
  const r = parseImport('movies.json', MANAGER_JSON);
  it('maps watched → watched list with an undated viewing, unwatched → want', () => {
    expect(r.records[0]).toMatchObject({ watched: true, watchedDates: [null], lists: ['watched'] });
    expect(r.records[1]).toMatchObject({ watched: false, lists: ['want'], rating: 9.5 });
  });
  it('normalises the legacy genre vocabulary', () => expect(r.records[1]!.genres).toEqual(['Animation', 'Fantasy', 'Family']));
  it('applies the import to the catalogue, creating stubs for unknown films without losing them', () => {
    const out = applyImport(r.records, catalog, []);
    expect(out.report).toMatchObject({ total: 3, matched: 2, created: 1, added: 3 });
    expect(out.stubs[0]).toMatchObject({ title: 'Unknown Local Film', provenance: { source: 'import' } });
    const local = out.entries.find((e) => e.titleId === out.stubs[0]!.id)!;
    expect(local.tags).toContain('mates');
    expect(out.stubs[0]!.collectionId).toBe('user:local-saga');
  });
  it('is idempotent: importing twice does not duplicate viewings or entries', () => {
    const once = applyImport(r.records, catalog, []);
    const twice = applyImport(r.records, catalog, once.entries);
    expect(twice.entries.length).toBe(once.entries.length);
    for (const e of twice.entries) expect(e.views.length).toBe(once.entries.find((x) => x.titleId === e.titleId)!.views.length);
  });
  it('never overwrites an existing personal rating unless asked', () => {
    const existing = applyImport(r.records, catalog, []).entries.map((e) => (e.titleId === 'demo:spirited-away' ? { ...e, rating: 7 } : e));
    expect(applyImport(r.records, catalog, existing).entries.find((e) => e.titleId === 'demo:spirited-away')!.rating).toBe(7);
    expect(applyImport(r.records, catalog, existing, { overwriteRatings: true }).entries.find((e) => e.titleId === 'demo:spirited-away')!.rating).toBe(9.5);
  });
});

describe('other formats', () => {
  it('movie_manager CSV: pipe genres, skips nothing silently, warns on a bad year', () => {
    const r = parseImport('test_movies.csv', MANAGER_CSV);
    expect(r.records.map((x) => x.title)).toEqual(['Alien', 'Parasite', 'Bad Row']);
    expect(r.records[0]).toMatchObject({ genres: ['Science Fiction', 'Horror'], rating: 9, series: 'Alien' });
    expect(r.warnings.some((w) => w.includes('Bad Row'))).toBe(true);
  });
  it('Movies/movie_data.csv: MPAA text becomes a certification, never a personal rating', () => {
    const r = parseImport('movie_data.csv', MOVIES_PY);
    expect(r.records[0]).toMatchObject({ certification: 'PG-13', rating: null, genres: ['Drama', 'Mystery', 'Fantasy'], watched: false });
    expect(r.records[2]).toMatchObject({ genres: ['Animation', 'Family', 'Comedy'], watched: true });
  });
  it('splits legacy space-separated genres around known multi-word genres', () => expect(splitSpaceGenres('Kids and Family Comedy')).toEqual(['Family', 'Comedy']));
  it('Movie_List.csv: NZ date order, rewatch count, ids, directors', () => {
    const [rec] = parseImport('Movie_List.csv', ENRICHED).records;
    expect(rec).toMatchObject({ watchedDates: ['2023-03-12', null, null], rating: 9, directors: ['Steven Spielberg'], ids: { imdb: 'tt0073195', tmdb: '578' }, tags: ['classic'], runtime: 124 });
  });
  it('Letterboxd: half-star ratings are doubled to /10, diary dates used, rewatch flagged', () => {
    const r = parseImport('diary.csv', LB_DIARY);
    expect(r.records.map((x) => x.rating)).toEqual([9, 8]);
    expect(r.records.map((x) => x.watchedDates[0])).toEqual(['2024-03-01', '2024-03-08']);
    const out = applyImport(r.records, catalog, []);
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0]!.views.map((v) => v.date)).toEqual(['2024-03-01', '2024-03-08']);
  });
  it('Letterboxd watchlist → want list', () => expect(parseImport('watchlist.csv', LB_WATCHLIST).records[0]!.lists).toEqual(['want']));
  it('IMDb: skips episodes, maps Sci-Fi, matches by IMDb id when known', () => {
    const r = parseImport('ratings.csv', IMDB);
    expect(r.records).toHaveLength(1);
    expect(r.records[0]).toMatchObject({ rating: 10, genres: ['Adventure', 'Drama', 'Science Fiction'], ids: { imdb: 'tt0816692' } });
    expect(r.warnings.some((w) => w.includes('Some Episode'))).toBe(true);
  });
  it('round-trips CinemaHub CSV export', () => {
    const first = applyImport(parseImport('diary.csv', LB_DIARY).records, catalog, []);
    const csv = exportCsv(first.entries, catalog.byId);
    const again = applyImport(parseImport('export.csv', csv).records, catalog, []);
    expect(again.entries[0]).toMatchObject({ titleId: 'demo:whiplash', rating: 9 });
    expect(again.entries[0]!.views.map((v) => v.date)).toEqual(['2024-03-01', '2024-03-08']);
  });
  it('dates', () => {
    expect(normaliseDate('2024-03-05T10:00:00Z')).toBe('2024-03-05');
    expect(normaliseDate('5/3/2024')).toBe('2024-03-05');
    expect(normaliseDate('nonsense')).toBeNull();
  });
});

describe('metadata matching', () => {
  const m = (title: string, year?: number) => matchTitle(catalog, { title, year })?.titleId;
  it('matches exact title+year, ignoring case, punctuation and leading articles', () => {
    expect(m('the godfather', 1972)).toBe('demo:the-godfather');
    expect(m('Godfather', 1972)).toBe('demo:the-godfather');
    expect(m('WALL-E', 2008)).toBe('demo:wall-e');
    expect(m('Amelie', 2001)).toBe('demo:amelie');
  });
  it('treats roman numerals and "Part" consistently', () => {
    expect(m('The Godfather Part 2', 1974)).toBe('demo:the-godfather-part-ii');
    expect(m('Godfather: Part II', 1974)).toBe('demo:the-godfather-part-ii');
  });
  it('tolerates ±1 year (regional release dates) but not more', () => {
    expect(m('Parasite', 2020)).toBe('demo:parasite');
    expect(m('Parasite', 2015)).toBeUndefined();
  });
  it('fuzzy-matches typos but refuses unrelated titles', () => {
    expect(m('Inceptoin', 2010)).toBe('demo:inception');
    expect(m('Zzzzz Qqqq', 2010)).toBeUndefined();
  });
  it('does not confuse sequels with originals', () => expect(m('Toy Story 2', 1999)).toBe('demo:toy-story-2'));
  it('matches on external ids first', () => {
    const c = { titles: [{ ...catalog.get('demo:inception')!, provenance: { source: 'tmdb' as const, ids: { imdb: 'tt1375666' } } }] };
    expect(matchTitle(c, { title: 'totally different', ids: { imdb: 'tt1375666' } })?.method).toBe('external-id');
  });
});
