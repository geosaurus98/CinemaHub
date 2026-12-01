import { parseCsvTable, type CsvTable } from './csv';
import type { Catalog } from './catalog';
import { matchTitle, stubId } from './matching';
import { slug } from '@/data/demoFilms';
import { newEntry, newId } from './library';
import type { LibraryEntry, ListKey, Title } from './types';

export type ImportFormat =
  | 'movie-manager-json' | 'movie-manager-csv' | 'movies-py-csv' | 'movies-enriched-csv'
  | 'letterboxd-diary' | 'letterboxd-ratings' | 'letterboxd-watched' | 'letterboxd-watchlist'
  | 'imdb-ratings' | 'imdb-watchlist' | 'cinemahub-csv' | 'cinemahub-backup' | 'unknown';

export const FORMAT_LABELS: Record<ImportFormat, string> = {
  'movie-manager-json': 'Python movie_manager (movies.json)',
  'movie-manager-csv': 'Python movie_manager CSV (pipe-separated genres)',
  'movies-py-csv': 'Movies/movie_data.csv (Tkinter watchlist)',
  'movies-enriched-csv': 'Movies/Movie_List.csv (TMDb-enriched)',
  'letterboxd-diary': 'Letterboxd diary.csv',
  'letterboxd-ratings': 'Letterboxd ratings.csv',
  'letterboxd-watched': 'Letterboxd watched.csv',
  'letterboxd-watchlist': 'Letterboxd watchlist.csv',
  'imdb-ratings': 'IMDb ratings export',
  'imdb-watchlist': 'IMDb watchlist / list export',
  'cinemahub-csv': 'CinemaHub CSV export',
  'cinemahub-backup': 'CinemaHub full backup (JSON)',
  unknown: 'Unrecognised',
};

/** A normalised record from any source. Rating is always on CinemaHub's 0-10 scale. */
export interface ImportedRecord {
  title: string;
  year: number | null;
  kind: 'movie' | 'tv';
  watched: boolean;
  watchedDates: (string | null)[]; // one per viewing; null = undated
  rating: number | null;
  lists: ListKey[];
  tags: string[];
  notes: string;
  genres: string[];
  series?: string;
  seriesOrder?: number;
  certification?: string;
  runtime?: number;
  directors: string[];
  countries: string[];
  languages: string[];
  priority?: number;
  ids: { tmdb?: string; imdb?: string };
  source: ImportFormat;
}

export interface ParseResult { format: ImportFormat; records: ImportedRecord[]; warnings: string[] }

const blank = (source: ImportFormat): ImportedRecord => ({
  title: '', year: null, kind: 'movie', watched: false, watchedDates: [], rating: null, lists: [], tags: [], notes: '', genres: [],
  directors: [], countries: [], languages: [], ids: {}, source,
});

// ---- genre normalisation: map the user's legacy vocabulary onto CinemaHub's TMDB-style genres ----
const GENRE_MAP: Record<string, string> = {
  animated: 'Animation', animation: 'Animation', 'sci-fi': 'Science Fiction', scifi: 'Science Fiction', 'science fiction': 'Science Fiction',
  'kids and family': 'Family', 'kids & family': 'Family', 'film noir': 'Film-Noir', 'film-noir': 'Film-Noir', 'tv movie': 'TV Movie',
};
const MULTI_WORD_GENRES = ['kids and family', 'science fiction', 'film noir', 'tv movie', 'reality tv'];

export function normaliseGenre(g: string): string {
  const k = g.trim().toLowerCase();
  if (!k) return '';
  return GENRE_MAP[k] ?? k.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Splits legacy space-separated genre text ("Kids and Family Comedy") using known multi-word genres. */
export function splitSpaceGenres(text: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    // greedy: try the longest known multi-word genre starting at this word, preserving source order
    const hit = MULTI_WORD_GENRES.find((mw) => words.slice(i, i + mw.split(' ').length).join(' ').toLowerCase() === mw);
    if (hit) { out.push(hit); i += hit.split(' ').length; } else { out.push(words[i]!); i++; }
  }
  return [...new Set(out.map(normaliseGenre).filter(Boolean))];
}

export const splitGenres = (text: string, sep: RegExp = /[|,;]/) => [...new Set(text.split(sep).map(normaliseGenre).filter(Boolean))];

// ---- value helpers ----
const num = (s: string | undefined): number | null => {
  if (s == null || s.trim() === '') return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const yearOf = (s: string | undefined): number | null => {
  const n = num(s);
  return n && n >= 1850 && n <= 2200 ? Math.trunc(n) : null;
};
const truthy = (s: unknown) => typeof s === 'boolean' ? s : ['true', 'yes', 'y', '1', 'watched', 'x'].includes(String(s ?? '').trim().toLowerCase());

/** Accepts YYYY-MM-DD, ISO timestamps, D/M/YYYY (NZ order) and returns YYYY-MM-DD or null. */
export function normaliseDate(s: string | undefined): string | null {
  const v = (s ?? '').trim();
  if (!v) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(v);
  if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return null;
}

const clampRating = (n: number | null, scale = 10): number | null => (n == null ? null : Math.min(10, Math.max(0, Math.round(((n / scale) * 10) * 2) / 2)));

export function detectFormat(filename: string, text: string): ImportFormat {
  const trimmed = text.replace(/^﻿/, '').trimStart();
  if (trimmed.startsWith('{')) {
    try { const j = JSON.parse(trimmed); if (j?.app === 'cinemahub') return 'cinemahub-backup'; } catch { /* fall through */ }
  }
  if (trimmed.startsWith('[')) {
    try { const j = JSON.parse(trimmed); if (Array.isArray(j) && (j.length === 0 || (typeof j[0] === 'object' && 'title' in j[0] && 'year' in j[0]))) return 'movie-manager-json'; } catch { /* fall through */ }
    return 'unknown';
  }
  const { headers, rows } = parseCsvTable(text);
  const h = new Set(headers.map((x) => x.toLowerCase()));
  const lower = filename.toLowerCase();
  if (h.has('letterboxd uri')) {
    if (h.has('watched date')) return 'letterboxd-diary';
    if (h.has('rating')) return 'letterboxd-ratings';
    return lower.includes('watchlist') ? 'letterboxd-watchlist' : 'letterboxd-watched';
  }
  if (h.has('const')) return h.has('your rating') ? 'imdb-ratings' : 'imdb-watchlist';
  if (h.has('my rating (/10)')) return 'movies-enriched-csv';
  if (h.has('watched_dates') && h.has('lists')) return 'cinemahub-csv';
  if (h.has('title') && h.has('genres') && h.has('watched') && h.has('series')) {
    const mpaa = /^(g|pg|pg\s*-\s*13|r|nc-17|nr|m|unrated|not rated)$/i;
    const withRating = rows.filter((r) => (r['Rating'] ?? r['rating'] ?? '') !== '');
    const mpaaCount = withRating.filter((r) => mpaa.test(r['Rating'] ?? r['rating'] ?? '')).length;
    const pipes = rows.some((r) => (r['Genres'] ?? r['genres'] ?? '').includes('|'));
    return !pipes && (withRating.length === 0 ? headers.includes('Title') : mpaaCount >= withRating.length / 2) ? 'movies-py-csv' : 'movie-manager-csv';
  }
  return 'unknown';
}

// ---- per-format parsers ----

function parseMovieManagerJson(text: string): ParseResult {
  const warnings: string[] = [];
  const data = JSON.parse(text.replace(/^﻿/, '')) as unknown;
  if (!Array.isArray(data)) return { format: 'movie-manager-json', records: [], warnings: ['Expected a JSON array of movies.'] };
  const records: ImportedRecord[] = [];
  data.forEach((raw: Record<string, unknown>, i) => {
    const title = String(raw.title ?? '').trim();
    if (!title) { warnings.push(`Entry ${i + 1} has no title and was skipped.`); return; }
    const r = blank('movie-manager-json');
    r.title = title;
    r.year = yearOf(String(raw.year ?? ''));
    r.genres = Array.isArray(raw.genres) ? (raw.genres as string[]).map(normaliseGenre).filter(Boolean) : [];
    r.series = typeof raw.series === 'string' && raw.series ? raw.series : undefined;
    r.watched = truthy(raw.watched);
    r.rating = typeof raw.rating === 'number' ? clampRating(raw.rating) : null;
    r.tags = Array.isArray(raw.tags) ? (raw.tags as string[]).map((t) => String(t).toLowerCase()) : [];
    // movie_manager has no dates: a watched movie becomes one undated viewing. Unwatched means "in my collection, not yet seen".
    r.watchedDates = r.watched ? [null] : [];
    r.lists = r.watched ? ['watched'] : ['want'];
    records.push(r);
  });
  return { format: 'movie-manager-json', records, warnings };
}

function parseMovieManagerCsv(t: CsvTable): ParseResult {
  const warnings: string[] = [];
  const records: ImportedRecord[] = [];
  const get = (row: Record<string, string>, k: string) => row[k] ?? row[k[0]!.toUpperCase() + k.slice(1)] ?? '';
  t.rows.forEach((row, i) => {
    const r = blank('movie-manager-csv');
    r.title = get(row, 'title');
    if (!r.title) return;
    r.year = yearOf(get(row, 'year'));
    if (r.year == null) warnings.push(`Row ${i + 2} (${r.title}) has no valid year; matching will rely on the title only.`);
    r.rating = clampRating(num(get(row, 'rating')));
    r.genres = splitGenres(get(row, 'genres'), /\|/);
    r.series = get(row, 'series') || undefined;
    r.watched = truthy(get(row, 'watched'));
    r.watchedDates = r.watched ? [null] : [];
    r.lists = r.watched ? ['watched'] : ['want'];
    records.push(r);
  });
  return { format: 'movie-manager-csv', records, warnings };
}

function parseMoviesPy(t: CsvTable): ParseResult {
  const records: ImportedRecord[] = [];
  for (const row of t.rows) {
    const r = blank('movies-py-csv');
    r.title = row['Title'] ?? '';
    if (!r.title) continue;
    r.year = yearOf(row['Year']);
    // "Rating" in this file is an MPAA content rating, NOT a personal score.
    const cert = (row['Rating'] ?? '').replace(/\s*-\s*/g, '-').trim();
    if (cert) r.certification = cert;
    r.genres = splitSpaceGenres(row['Genres'] ?? '');
    r.series = row['Series'] || undefined;
    r.watched = truthy(row['Watched']);
    r.watchedDates = r.watched ? [null] : [];
    r.lists = r.watched ? ['watched'] : ['want'];
    records.push(r);
  }
  return { format: 'movies-py-csv', records, warnings: ['"Rating" values (PG-13, R, …) were imported as age classifications, not personal ratings.'] };
}

function parseEnriched(t: CsvTable): ParseResult {
  const records: ImportedRecord[] = [];
  for (const row of t.rows) {
    const r = blank('movies-enriched-csv');
    r.title = row['Title'] ?? '';
    if (!r.title) continue;
    r.year = yearOf(row['Year']);
    const date = normaliseDate(row['Watched Date']);
    const rewatch = Math.max(0, Math.trunc(num(row['Rewatch Count']) ?? 0));
    r.rating = clampRating(num(row['My Rating (/10)']));
    r.watched = !!date || r.rating != null || rewatch > 0 || /^watched$/i.test(row['Status'] ?? '');
    if (r.watched) r.watchedDates = [date, ...Array.from({ length: rewatch }, () => null)];
    r.lists = r.watched ? ['watched'] : ['want'];
    r.directors = (row['Director(s)'] ?? '').split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
    r.genres = splitGenres(row['Genres'] ?? '', /[,;|]/);
    r.runtime = num(row['Runtime (min)']) ?? undefined;
    r.countries = (row['Country'] ?? '').split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
    const lang = (row['Language'] ?? '').trim();
    r.languages = lang ? [lang.toLowerCase()] : [];
    r.series = row['Collection/Series'] || undefined;
    r.seriesOrder = num(row['Series Order']) ?? undefined;
    r.tags = (row['Tags'] ?? '').split(/[,;|]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    r.notes = row['Notes'] ?? '';
    if (row['IMDb ID']) r.ids.imdb = row['IMDb ID'];
    if (row['TMDb ID']) r.ids.tmdb = String(Math.trunc(Number(row['TMDb ID']) || 0) || row['TMDb ID']);
    records.push(r);
  }
  return { format: 'movies-enriched-csv', records, warnings: [] };
}

function parseLetterboxd(format: ImportFormat, t: CsvTable): ParseResult {
  const records: ImportedRecord[] = [];
  for (const row of t.rows) {
    const r = blank(format);
    r.title = row['Name'] ?? '';
    if (!r.title) continue;
    r.year = yearOf(row['Year']);
    const stars = num(row['Rating']);
    r.rating = stars == null ? null : clampRating(stars, 5); // Letterboxd is 0.5-5 stars
    if (format === 'letterboxd-watchlist') { r.lists = ['want']; }
    else {
      r.watched = true; r.lists = ['watched'];
      const wd = normaliseDate(row['Watched Date']) ?? (format === 'letterboxd-diary' ? normaliseDate(row['Date']) : null);
      // watched.csv's Date is when it was logged, not when it was watched, so it is deliberately not used as a viewing date.
      r.watchedDates = [format === 'letterboxd-diary' ? wd : null];
      if (row['Rewatch']?.toLowerCase() === 'yes') r.lists.push('rewatch');
      r.tags = (row['Tags'] ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    }
    records.push(r);
  }
  return { format, records, warnings: [] };
}

function parseImdb(format: ImportFormat, t: CsvTable): ParseResult {
  const records: ImportedRecord[] = [];
  const warnings: string[] = [];
  for (const row of t.rows) {
    const type = (row['Title Type'] ?? '').toLowerCase();
    if (type === 'tvepisode' || type === 'videogame' || type === 'podcastepisode') { warnings.push(`Skipped ${row['Title'] ?? row['Const']} (${row['Title Type']}).`); continue; }
    const r = blank(format);
    r.title = row['Title'] ?? '';
    if (!r.title) continue;
    r.year = yearOf(row['Year']);
    r.kind = type.startsWith('tv') && type !== 'tvmovie' ? 'tv' : 'movie';
    r.ids.imdb = row['Const'];
    r.runtime = num(row['Runtime (mins)']) ?? undefined;
    r.genres = splitGenres(row['Genres'] ?? '', /,/);
    r.directors = (row['Directors'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (format === 'imdb-ratings') {
      r.rating = clampRating(num(row['Your Rating'])); r.watched = true; r.lists = ['watched'];
      r.watchedDates = [normaliseDate(row['Date Rated'])]; // date rated is the best available proxy; flagged below
    } else r.lists = ['want'];
    records.push(r);
  }
  if (format === 'imdb-ratings') warnings.push('IMDb exports record the date you rated a title, which is used as the viewing date. Edit viewing dates afterwards if they differ.');
  return { format, records, warnings };
}

function parseCinemaHubCsv(t: CsvTable): ParseResult {
  const records: ImportedRecord[] = [];
  for (const row of t.rows) {
    const r = blank('cinemahub-csv');
    r.title = row['title'] ?? '';
    if (!r.title) continue;
    r.year = yearOf(row['year']);
    r.kind = row['kind'] === 'tv' ? 'tv' : 'movie';
    r.lists = (row['lists'] ?? '').split('|').filter(Boolean) as ListKey[];
    r.rating = num(row['rating']);
    r.priority = num(row['priority']) ?? 0;
    r.tags = (row['tags'] ?? '').split('|').filter(Boolean);
    r.notes = row['notes'] ?? '';
    const dates = (row['watched_dates'] ?? '').split('|');
    const count = Math.trunc(num(row['view_count']) ?? 0);
    r.watchedDates = (row['watched_dates'] ?? '') === '' ? Array.from({ length: Math.max(count, r.lists.includes('watched') ? 1 : 0) }, () => null) : dates.map((d) => normaliseDate(d));
    r.watched = r.watchedDates.length > 0;
    if (row['tmdb_id']) r.ids.tmdb = row['tmdb_id'];
    if (row['imdb_id']) r.ids.imdb = row['imdb_id'];
    records.push(r);
  }
  return { format: 'cinemahub-csv', records, warnings: [] };
}

export function parseImport(filename: string, text: string): ParseResult {
  const format = detectFormat(filename, text);
  try {
    switch (format) {
      case 'movie-manager-json': return parseMovieManagerJson(text);
      case 'movie-manager-csv': return parseMovieManagerCsv(parseCsvTable(text));
      case 'movies-py-csv': return parseMoviesPy(parseCsvTable(text));
      case 'movies-enriched-csv': return parseEnriched(parseCsvTable(text));
      case 'letterboxd-diary': case 'letterboxd-ratings': case 'letterboxd-watched': case 'letterboxd-watchlist':
        return parseLetterboxd(format, parseCsvTable(text));
      case 'imdb-ratings': case 'imdb-watchlist': return parseImdb(format, parseCsvTable(text));
      case 'cinemahub-csv': return parseCinemaHubCsv(parseCsvTable(text));
      default: return { format, records: [], warnings: [format === 'cinemahub-backup' ? 'This is a full backup: use Settings → Restore backup.' : 'Unrecognised file format.'] };
    }
  } catch (err) {
    return { format, records: [], warnings: [`Could not read this file: ${err instanceof Error ? err.message : String(err)}`] };
  }
}

// ---- applying records to the library ----

export interface ImportOptions { overwriteRatings?: boolean; fuzzy?: boolean; now?: Date }
export interface ImportReport {
  total: number;
  matched: number;
  created: number; // stub titles created because nothing in the catalogue matched
  updated: number; // existing library entries merged
  added: number; // new library entries
  lowConfidence: { title: string; year: number | null; matchedTo: string; confidence: number }[];
}

export interface ImportOutcome { entries: LibraryEntry[]; stubs: Title[]; report: ImportReport }

export function recordToStub(r: ImportedRecord): Title {
  const id = stubId(r.title, r.year);
  return {
    id, kind: r.kind, title: r.title, year: r.year ?? undefined, genres: r.genres, runtime: r.runtime,
    certification: r.certification ? { region: 'US', value: r.certification } : undefined,
    countries: r.countries, languages: r.languages, writers: [], cast: [], companies: [], ratings: [],
    directors: r.directors.map((name) => ({ personId: `p:${slug(name)}`, name })),
    collectionId: r.series ? `user:${slug(r.series)}` : undefined, collectionOrder: r.seriesOrder, hue: hueFor(id),
    provenance: { source: 'import', ids: { ...(r.ids.tmdb ? { tmdb: r.ids.tmdb } : {}), ...(r.ids.imdb ? { imdb: r.ids.imdb } : {}), ...(r.series ? { seriesName: r.series } : {}), ...(r.source ? { importedFrom: r.source } : {}) } },
  };
}
const hueFor = (s: string) => { let h = 7; for (const c of s) h = (h * 33 + c.charCodeAt(0)) % 360; return h; };

/**
 * Merges imported records into the library. Idempotent: importing the same file twice yields the same library.
 * Existing personal ratings win unless `overwriteRatings` is set; viewings are de-duplicated by date.
 */
export function applyImport(
  records: ImportedRecord[],
  catalog: Pick<Catalog, 'titles'>,
  existing: LibraryEntry[],
  opts: ImportOptions = {},
): ImportOutcome {
  const now = opts.now ?? new Date();
  const byTitle = new Map(existing.map((e) => [e.titleId, e]));
  const stubs = new Map<string, Title>();
  const known = [...catalog.titles];
  const report: ImportReport = { total: records.length, matched: 0, created: 0, updated: 0, added: 0, lowConfidence: [] };
  const touched = new Map<string, LibraryEntry>();

  for (const r of records) {
    let titleId: string;
    const m = matchTitle({ titles: known }, { title: r.title, year: r.year, ids: r.ids }, r.kind);
    if (m) {
      titleId = m.titleId; report.matched++;
      if (m.confidence < 0.9) report.lowConfidence.push({ title: r.title, year: r.year, matchedTo: known.find((t) => t.id === m.titleId)?.title ?? m.titleId, confidence: m.confidence });
    } else {
      const stub = recordToStub(r);
      titleId = stub.id;
      if (!stubs.has(stub.id) && !known.some((t) => t.id === stub.id)) { stubs.set(stub.id, stub); known.push(stub); report.created++; }
    }

    let e = touched.get(titleId) ?? byTitle.get(titleId);
    const isNew = !e;
    e = e ? { ...e } : newEntry(titleId, now);
    for (const l of r.lists) if (!e.lists.includes(l)) e.lists = [...e.lists, l];
    if (r.watched) {
      e.lists = e.lists.filter((l) => l !== 'want');
      if (!e.lists.includes('watched')) e.lists = [...e.lists, 'watched'];
    } else if (!e.lists.includes('watched') && e.lists.length === 0) e.lists = ['want'];
    if (r.rating != null && (e.rating == null || opts.overwriteRatings)) e.rating = r.rating;
    if (r.priority && !e.priority) e.priority = r.priority;
    for (const t of r.tags) if (!e.tags.includes(t)) e.tags = [...e.tags, t];
    if (r.notes && !e.notes.includes(r.notes)) e.notes = e.notes ? `${e.notes}\n${r.notes}` : r.notes;

    const views = [...e.views];
    for (const d of r.watchedDates) if (d && !views.some((v) => v.date === d)) views.push({ id: newId(), date: d });
    // Pad with undated viewings so the viewing count matches the source; re-importing never inflates it.
    while (views.length < r.watchedDates.length) views.push({ id: newId(), date: null });
    e.views = views;

    touched.set(titleId, e);
    if (isNew) report.added++; else report.updated++;
  }
  return { entries: [...touched.values()], stubs: [...stubs.values()], report };
}
