import type { Catalog } from './catalog';
import { primaryRating, ratingOutOf10 } from './catalog';
import { addDays, daysBetween } from './dates';
import { shortestConnection } from './graph';
import { pick, seeded, shuffle, type Rng } from './rng';
import type { Title } from './types';

export type GameType = 'cast' | 'year' | 'director' | 'order' | 'higherlower' | 'connect' | 'filmography' | 'poster';
export type Difficulty = 'easy' | 'medium' | 'hard';

export const GAME_INFO: Record<GameType, { label: string; blurb: string }> = {
  cast: { label: 'Guess the film from its cast', blurb: 'A few names, one film.' },
  year: { label: 'Guess the release year', blurb: 'How close can you get?' },
  director: { label: 'Identify the director', blurb: 'Who was behind the camera?' },
  order: { label: 'Order films chronologically', blurb: 'Oldest to newest.' },
  higherlower: { label: 'Higher or lower', blurb: 'Which has the higher provider rating?' },
  connect: { label: 'Connect two actors', blurb: 'Find the film they share.' },
  filmography: { label: 'Filmography challenge', blurb: 'Which film is in their credits?' },
  poster: { label: 'Guess from a poster crop', blurb: 'Needs real poster artwork from a connected provider.' },
};

export interface Question {
  id: string; type: GameType; prompt: string; detail?: string;
  options?: string[]; // multiple choice labels
  answer: string | number | string[]; // option label, year, or ordered ids
  items?: { id: string; label: string }[]; // for ordering
  tolerance?: number; poster?: string; explanation: string;
}

const pool = (catalog: Catalog) => catalog.titles.filter((t) => t.kind === 'movie' && t.year && t.cast.length >= 2);
const famous = (ts: Title[]) => [...ts].sort((a, b) => (b.ratings[0]?.score ?? 0) - (a.ratings[0]?.score ?? 0));
/** Easier questions draw from the better-known half of the pool, harder from all of it. */
const poolFor = (catalog: Catalog, d: Difficulty) => { const p = famous(pool(catalog)); return d === 'easy' ? p.slice(0, Math.ceil(p.length * 0.5)) : p; };

function distractors<T>(all: T[], correct: T, n: number, rng: Rng, key: (t: T) => string, close?: (t: T) => number): T[] {
  const others = all.filter((x) => key(x) !== key(correct));
  const sorted = close ? [...others].sort((a, b) => close(a) - close(b)).slice(0, Math.max(n * 3, 8)) : others;
  return shuffle(sorted, rng).slice(0, n);
}

export function makeQuestion(type: GameType, catalog: Catalog, difficulty: Difficulty, rng: Rng, idSeed = ''): Question | null {
  const films = poolFor(catalog, difficulty);
  if (films.length < 6) return null;
  const f = pick(films, rng)!;
  const id = `${type}:${f.id}:${idSeed}`;
  const closeness = (t: Title) => Math.abs((t.year ?? 0) - (f.year ?? 0)) + (t.genres.some((g) => f.genres.includes(g)) ? 0 : 30);
  switch (type) {
    case 'cast': {
      const n = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 3 : 2;
      const names = f.cast.slice(0, n).map((c) => c.name);
      const opts = shuffle([f, ...distractors(pool(catalog), f, 3, rng, (t) => t.id, closeness)], rng).map((t) => t.title);
      return { id, type, prompt: 'Which film features these cast members?', detail: names.join(', '), options: opts, answer: f.title, explanation: `${f.title} (${f.year}) stars ${f.cast.slice(0, 3).map((c) => c.name).join(', ')}.` };
    }
    case 'year':
      return { id, type, prompt: `In what year was ${f.title} first released?`, detail: `Directed by ${f.directors.map((d) => d.name).join(' & ')}`, answer: f.year!, tolerance: difficulty === 'easy' ? 10 : difficulty === 'medium' ? 5 : 2, explanation: `${f.title} was released in ${f.year}.` };
    case 'director': {
      const dirs = [...new Map(pool(catalog).flatMap((t) => t.directors).map((d) => [d.personId, d.name])).values()];
      const correct = f.directors[0]!.name;
      const opts = shuffle([correct, ...shuffle(dirs.filter((d) => d !== correct), rng).slice(0, 3)], rng);
      return { id, type, prompt: `Who directed ${f.title}${difficulty === 'hard' ? '' : ` (${f.year})`}?`, options: opts, answer: correct, explanation: `${f.title} was directed by ${f.directors.map((d) => d.name).join(' & ')}.` };
    }
    case 'order': {
      const n = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 4 : 5;
      const set = shuffle(films, rng).filter((t, i, a) => a.findIndex((x) => x.year === t.year) === i).slice(0, n);
      if (set.length < n) return null;
      const correct = [...set].sort((a, b) => a.year! - b.year!).map((t) => t.id);
      return { id: `order:${correct.join('+')}:${idSeed}`, type, prompt: 'Put these films in release order, oldest first.', items: shuffle(set, rng).map((t) => ({ id: t.id, label: t.title })), answer: correct, explanation: set.sort((a, b) => a.year! - b.year!).map((t) => `${t.title} (${t.year})`).join(' → ') };
    }
    case 'higherlower': {
      // Only compare titles rated by the same provider, so scores are comparable.
      const rated = films.filter((t) => primaryRating(t));
      const a = pick(rated, rng)!; const pa = primaryRating(a)!;
      const cands = rated.filter((t) => t.id !== a.id && primaryRating(t)!.provider === pa.provider && ratingOutOf10(primaryRating(t)!) !== ratingOutOf10(pa)
        && Math.abs(ratingOutOf10(primaryRating(t)!) - ratingOutOf10(pa)) >= (difficulty === 'easy' ? 1 : difficulty === 'medium' ? 0.5 : 0.2));
      const b = pick(cands, rng);
      if (!b) return null;
      const hi = ratingOutOf10(primaryRating(b)!) > ratingOutOf10(pa) ? b.title : a.title;
      return { id: `hl:${a.id}:${b.id}:${idSeed}`, type, prompt: 'Which film has the higher rating?', options: shuffle([a.title, b.title], rng), answer: hi, explanation: `${a.title}: ${pa.score.toFixed(1)}, ${b.title}: ${primaryRating(b)!.score.toFixed(1)} (${pa.provider === 'demo' ? 'illustrative demo scores' : pa.provider}).` };
    }
    case 'connect': {
      const shared = films.filter((t) => t.cast.length >= 2);
      const t = pick(shared, rng)!;
      const [x, y] = shuffle(t.cast.slice(0, 4), rng);
      if (!x || !y) return null;
      const films2 = pool(catalog).filter((m) => m.cast.some((c) => c.personId === x.personId) && m.cast.some((c) => c.personId === y.personId));
      const correct = films2[0]!.title;
      const opts = shuffle([correct, ...distractors(pool(catalog), films2[0]!, 3, rng, (m) => m.id, closeness).filter((m) => !films2.includes(m)).map((m) => m.title)].slice(0, 4), rng);
      return { id: `connect:${x.personId}:${y.personId}:${idSeed}`, type, prompt: `${x.name} and ${y.name} both appear in which film?`, options: opts, answer: correct, explanation: `${films2.map((m) => m.title).join(', ')} feature${films2.length === 1 ? 's' : ''} both.` };
    }
    case 'filmography': {
      const d = f.directors[0]!;
      const theirs = catalog.filmography(d.personId).filter((x) => x.roles.includes('director')).map((x) => x.title);
      if (theirs.length < 2) return null;
      const correct = pick(theirs, rng)!;
      const wrong = shuffle(pool(catalog).filter((t) => !t.directors.some((x) => x.personId === d.personId)), rng).slice(0, 3);
      return { id: `film:${d.personId}:${idSeed}`, type, prompt: `Which of these films did ${d.name} direct?`, options: shuffle([correct, ...wrong], rng).map((t) => t.title), answer: correct.title, explanation: `${d.name} directed ${theirs.map((t) => t.title).join(', ')}.` };
    }
    case 'poster': {
      const withPoster = films.filter((t) => t.poster);
      if (withPoster.length < 6) return null;
      const t = pick(withPoster, rng)!;
      return { id: `poster:${t.id}:${idSeed}`, type, prompt: 'Which film is this poster from?', poster: t.poster, options: shuffle([t, ...shuffle(withPoster.filter((x) => x.id !== t.id), rng).slice(0, 3)], rng).map((x) => x.title), answer: t.title, explanation: `${t.title} (${t.year}).` };
    }
  }
}

/** Score 0..1. Year questions earn partial credit inside the tolerance; ordering is exact. */
export function checkAnswer(q: Question, given: string | number | string[]): { correct: boolean; score: number } {
  if (q.type === 'year') {
    const diff = Math.abs(Number(given) - Number(q.answer));
    const tol = q.tolerance ?? 5;
    return { correct: diff === 0, score: diff === 0 ? 1 : diff <= tol ? Math.round((1 - diff / (tol + 1)) * 100) / 100 : 0 };
  }
  if (q.type === 'order') {
    const ok = Array.isArray(given) && given.length === (q.answer as string[]).length && given.every((x, i) => x === (q.answer as string[])[i]);
    return { correct: ok, score: ok ? 1 : 0 };
  }
  const ok = String(given) === String(q.answer);
  return { correct: ok, score: ok ? 1 : 0 };
}

// ---- daily challenge ----

const DAILY_TYPES: GameType[] = ['cast', 'year', 'director', 'order', 'higherlower', 'connect', 'filmography'];

/** Same questions for everyone on a given NZ date; no server needed because the date is the seed. */
export function dailyQuestions(catalog: Catalog, dateKey: string, count = 5): Question[] {
  const rng = seeded(`cinemahub:${dateKey}`);
  const out: Question[] = [];
  let guard = 0;
  while (out.length < count && guard++ < 40) {
    const type = DAILY_TYPES[(out.length + Math.floor(rng() * DAILY_TYPES.length)) % DAILY_TYPES.length]!;
    const q = makeQuestion(type, catalog, 'medium', rng, `${dateKey}:${out.length}`);
    if (q && !out.some((o) => o.id === q.id)) out.push(q);
  }
  return out;
}

export const dailyTrivia = (catalog: Catalog, dateKey: string) => dailyQuestions(catalog, dateKey, 1)[0] ?? null;

// ---- statistics ----

export interface GameStats {
  played: number; correct: number; points: number;
  byGame: Record<string, { played: number; correct: number; best: number }>;
  byDifficulty: Record<string, { played: number; correct: number }>;
  streak: { current: number; best: number; lastDay: string | null }; // consecutive days with a completed daily
  dailyResults: Record<string, { score: number; of: number }>;
  personalBests: { runStreak: number; dailyScore: number };
}
export const emptyGameStats = (): GameStats => ({
  played: 0, correct: 0, points: 0, byGame: {}, byDifficulty: {}, streak: { current: 0, best: 0, lastDay: null }, dailyResults: {}, personalBests: { runStreak: 0, dailyScore: 0 },
});

export function recordAnswer(s: GameStats, type: GameType, difficulty: Difficulty, result: { correct: boolean; score: number }, runStreak = 0): GameStats {
  const g = s.byGame[type] ?? { played: 0, correct: 0, best: 0 };
  const d = s.byDifficulty[difficulty] ?? { played: 0, correct: 0 };
  return {
    ...s, played: s.played + 1, correct: s.correct + (result.correct ? 1 : 0), points: Math.round((s.points + result.score * 10 * (difficulty === 'hard' ? 3 : difficulty === 'medium' ? 2 : 1)) * 100) / 100,
    byGame: { ...s.byGame, [type]: { played: g.played + 1, correct: g.correct + (result.correct ? 1 : 0), best: Math.max(g.best, runStreak) } },
    byDifficulty: { ...s.byDifficulty, [difficulty]: { played: d.played + 1, correct: d.correct + (result.correct ? 1 : 0) } },
    personalBests: { ...s.personalBests, runStreak: Math.max(s.personalBests.runStreak, runStreak) },
  };
}

/** Completing a daily on consecutive NZ days extends the streak; a missed day resets it. Re-submitting the same day is a no-op. */
export function recordDaily(s: GameStats, dateKey: string, score: number, of: number): GameStats {
  if (s.dailyResults[dateKey]) return s;
  const last = s.streak.lastDay;
  const current = last && daysBetween(last, dateKey) === 1 ? s.streak.current + 1 : last === dateKey ? s.streak.current : 1;
  return {
    ...s, dailyResults: { ...s.dailyResults, [dateKey]: { score, of } },
    streak: { current, best: Math.max(s.streak.best, current), lastDay: dateKey },
    personalBests: { ...s.personalBests, dailyScore: Math.max(s.personalBests.dailyScore, score) },
  };
}

/** A streak is "live" if the last daily was today or yesterday. */
export const liveStreak = (s: GameStats, today: string) => (s.streak.lastDay && daysBetween(s.streak.lastDay, today) <= 1 ? s.streak.current : 0);

export { shortestConnection, addDays };
