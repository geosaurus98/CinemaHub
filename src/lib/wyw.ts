import type { Catalog } from './catalog';
import { primaryRating, ratingOutOf10 } from './catalog';
import { allEpisodes, seriesProgress } from './episodes';
import { isWatched } from './library';
import { buildProfile, scoreTitle } from './recommend';
import { pick, shuffle, type Rng } from './rng';
import type { Availability, Episode, EpisodeProgress, Feedback, LibraryEntry, Settings, Title } from './types';

export type Mood = 'any' | 'relaxed' | 'thrilled' | 'thoughtful' | 'fun' | 'scared' | 'inspired' | 'romantic';
export const MOODS: Record<Mood, { label: string; genres: string[]; avoid: string[] }> = {
  any: { label: 'No preference', genres: [], avoid: [] },
  relaxed: { label: 'Relaxed', genres: ['Comedy', 'Family', 'Animation', 'Romance', 'Music', 'Musical'], avoid: ['Horror', 'War', 'Crime'] },
  thrilled: { label: 'On the edge of my seat', genres: ['Thriller', 'Mystery', 'Crime', 'Action'], avoid: ['Family'] },
  thoughtful: { label: 'Thoughtful', genres: ['Drama', 'Science Fiction', 'Documentary', 'History', 'Mystery'], avoid: [] },
  fun: { label: 'Fun & energetic', genres: ['Comedy', 'Adventure', 'Action', 'Animation'], avoid: ['War'] },
  scared: { label: 'A good scare', genres: ['Horror', 'Thriller'], avoid: ['Family'] },
  inspired: { label: 'Inspired', genres: ['Documentary', 'Sport', 'History', 'Drama', 'Adventure'], avoid: ['Horror'] },
  romantic: { label: 'Romantic', genres: ['Romance', 'Comedy', 'Drama'], avoid: ['Horror'] },
};

export interface Criteria {
  maxMinutes?: number; mood: Mood; genres: string[]; minRating: number; // 0-10, applied to the provider's own scale normalised to 10
  yearFrom?: number; yearTo?: number; services: string[]; group: boolean; languages: string[];
  novelty: number; // 0 = comfortably familiar, 1 = adventurous
  format: 'film' | 'episode' | 'series' | 'any';
  /** `strictStreaming`: when true, titles with unknown availability are excluded rather than flagged. */
  strictStreaming?: boolean; hiddenGems?: boolean; acclaimedClassic?: boolean; documentaryOnly?: boolean; includeWatched?: boolean;
}

export const defaultCriteria = (): Criteria => ({ mood: 'any', genres: [], minRating: 0, services: [], group: false, languages: [], novelty: 0.5, format: 'film' });

export interface Preset { id: string; label: string; description: string; criteria: Partial<Criteria>; random?: boolean }
export const PRESETS: Preset[] = [
  { id: 'short', label: 'Under 90 minutes', description: 'A short film for a short evening', criteria: { maxMinutes: 90, format: 'film' } },
  { id: 'great-unseen', label: 'A great film I have never seen', description: 'Highly rated and new to you', criteria: { minRating: 7.8, format: 'film' } },
  { id: 'classic', label: 'A critically acclaimed classic', description: 'Pre-1990, highly rated', criteria: { yearTo: 1989, minRating: 7.8, acclaimedClassic: true, format: 'film' } },
  { id: 'relaxing-comedy', label: 'A relaxing comedy', description: 'Light and easy', criteria: { mood: 'relaxed', genres: ['Comedy'], format: 'film' } },
  { id: 'mind-bending', label: 'A mind-bending thriller', description: 'Twisty and thought-provoking', criteria: { genres: ['Thriller', 'Mystery', 'Science Fiction'], minRating: 7.5, mood: 'thrilled', format: 'film' } },
  { id: 'documentary', label: 'An interesting documentary', description: 'Real stories worth your time', criteria: { genres: ['Documentary'], documentaryOnly: true, format: 'any' } },
  { id: 'friends', label: 'Something to watch with friends', description: 'Broad appeal, no one left behind', criteria: { group: true, mood: 'fun', maxMinutes: 140, format: 'film' } },
  { id: 'series', label: 'A series worth starting', description: 'Well-rated shows you have not begun', criteria: { format: 'series', minRating: 7.5 } },
  { id: 'gems', label: 'Hidden gems', description: 'Excellent, but less famous', criteria: { hiddenGems: true, minRating: 7.3, format: 'film', novelty: 0.8 } },
  { id: 'surprise', label: 'Surprise me', description: 'One random pick within your constraints', criteria: { format: 'any' }, random: true },
];

export type AvailabilityStatus = 'available' | 'unknown' | 'unavailable';
export interface WywResult { title: Title; score: number; reasons: string[]; availability: AvailabilityStatus; episode?: Episode; runtimeMinutes?: number }

const BROAD = new Set(['Comedy', 'Adventure', 'Action', 'Animation', 'Family', 'Science Fiction', 'Fantasy']);

/** Heuristic obscurity 0..1. Uses vote counts when a provider supplies them, otherwise a documented proxy. */
export function obscurity(t: Title): number {
  const votes = t.ratings.find((r) => r.votes != null)?.votes;
  if (votes != null) return 1 - Math.min(1, Math.log10(Math.max(10, votes)) / 6.2);
  return (t.collectionId ? 0 : 0.5) + (t.languages.some((l) => l !== 'en') ? 0.3 : 0) + (t.genres.includes('Documentary') ? 0.2 : 0);
}

export function availabilityFor(t: Title, services: string[], avail: Map<string, Availability>): AvailabilityStatus {
  if (!services.length) return 'unknown';
  const a = avail.get(t.id);
  if (!a) return 'unknown';
  return a.offers.some((o) => services.includes(o.service) && (o.type === 'subscription' || o.type === 'free' || o.type === 'ads')) ? 'available' : 'unavailable';
}

export interface WywContext {
  catalog: Catalog; entries: LibraryEntry[]; progress: EpisodeProgress[]; feedback: Feedback[]; settings: Pick<Settings, 'prefs'>;
  availability: Map<string, Availability>; today: string;
}

/** Returns the candidates that satisfy every hard constraint, with a score and plain-language reasons. */
export function whatToWatch(c: Criteria, ctx: WywContext, limit = 5, rng: Rng = Math.random): WywResult[] {
  const entryMap = new Map(ctx.entries.map((e) => [e.titleId, e]));
  const profile = buildProfile(ctx.entries, ctx.catalog);
  const blocked = new Set(ctx.feedback.filter((f) => f.kind === 'not_interested' || f.kind === 'seen').map((f) => f.titleId));
  const mood = MOODS[c.mood];
  const wanted = new Set([...c.genres]);
  const out: WywResult[] = [];

  for (const t of ctx.catalog.titles) {
    const e = entryMap.get(t.id);
    if (blocked.has(t.id) || e?.lists.includes('abandoned')) continue;
    const reasons: string[] = [];
    let runtimeMinutes: number | undefined = t.runtime;
    let episode: Episode | undefined;

    // ---- format ----
    if (c.format === 'film' && t.kind !== 'movie') continue;
    if (c.format === 'series' && t.kind !== 'tv') continue;
    if (t.kind === 'tv') {
      const prog = seriesProgress(t, ctx.progress, ctx.today);
      if (c.format === 'series') { if (prog.watched > 0) continue; }
      else if (c.format === 'episode') {
        const inProgress = prog.watched > 0 && !!prog.next;
        const startable = prog.watched === 0 && prog.aired > 0;
        if (!inProgress && !startable) continue;
        episode = prog.next ?? allEpisodes(t).find((x) => x.airDate && x.airDate <= ctx.today);
        runtimeMinutes = episode?.runtime ?? t.runtime;
        if (episode) reasons.push(inProgress ? `Next episode of a series you are watching: S${episode.season}E${episode.number}` : `Start with S${episode.season}E${episode.number}`);
      } else if (prog.watched > 0 && !c.includeWatched && prog.finished) continue;
    } else if (c.format === 'episode') continue;

    if (!c.includeWatched && t.kind === 'movie' && isWatched(e)) continue;

    // ---- hard constraints ----
    if (c.maxMinutes != null) { if (runtimeMinutes == null) continue; if (runtimeMinutes > c.maxMinutes) continue; reasons.push(`${runtimeMinutes} min fits your ${c.maxMinutes}-minute window`); }
    if (c.yearFrom && (!t.year || t.year < c.yearFrom)) continue;
    if (c.yearTo && (!t.year || t.year > c.yearTo)) continue;
    if (c.languages.length && !t.languages.some((l) => c.languages.includes(l))) continue;
    if (c.documentaryOnly && !t.genres.includes('Documentary') && t.tvFormat !== 'documentary') continue;
    if (wanted.size && !t.genres.some((g) => wanted.has(g))) continue;
    if (mood.avoid.some((g) => t.genres.includes(g)) && !t.genres.some((g) => wanted.has(g))) continue;
    if (c.group) {
      if (t.genres.includes('Horror')) continue;
      if ((t.runtime ?? 0) > 170) continue;
    }
    const pr = primaryRating(t);
    const r10 = pr ? ratingOutOf10(pr) : null;
    if (c.minRating > 0) { if (r10 == null || r10 < c.minRating) continue; }
    if (c.hiddenGems && obscurity(t) < 0.45) continue;

    const status = availabilityFor(t, c.services, ctx.availability);
    if (c.services.length) {
      if (status === 'unavailable') continue;
      if (status === 'unknown' && c.strictStreaming) continue;
      reasons.push(status === 'available' ? 'Available on a service you subscribe to' : 'Streaming availability unknown for your services');
    }

    // ---- soft scoring ----
    const personal = scoreTitle(t, profile, e, ctx.catalog, entryMap, { settings: ctx.settings });
    let score = 5 + (r10 != null ? (r10 - 6.5) * 1.2 : 0);
    // familiarity vs novelty: familiar leans on taste fit, novel leans on obscurity and unfamiliar genres
    const familiarity = Math.max(0, Math.min(3, personal.score));
    score += (1 - c.novelty) * familiarity * 1.5;
    const unseenGenre = t.genres.filter((g) => !(profile.genres.find((a) => a.key === g)?.evidence)).length;
    score += c.novelty * (obscurity(t) * 2 + unseenGenre * 0.7);
    if (mood.genres.length) { const hit = t.genres.filter((g) => mood.genres.includes(g)); score += hit.length * 0.8; if (hit.length) reasons.push(`Matches your “${mood.label.toLowerCase()}” mood (${hit.slice(0, 2).join(', ')})`); }
    if (c.group && t.genres.some((g) => BROAD.has(g))) { score += 1; reasons.push('Broad appeal for a group'); }
    if (c.acclaimedClassic && r10 != null) { score += 1.5; reasons.push(`Acclaimed classic from ${t.year}`); }
    if (c.hiddenGems) reasons.push('Highly rated but less widely seen');
    if (e?.lists.includes('want')) { score += 0.8 + e.priority * 0.3; reasons.push('On your watchlist'); }
    if (pr && r10 != null && r10 >= 7.8) reasons.push(`Strong ${pr.provider === 'demo' ? 'demo' : pr.provider.toUpperCase()} score (${pr.score.toFixed(1)}/${pr.scale})`);
    const taste = personal.reasons.filter((r) => r.weight > 0.3 && r.kind === 'taste')[0];
    if (taste) reasons.push(taste.label);
    if (t.kind === 'movie' && !isWatched(e)) reasons.push('You have not seen it');
    out.push({ title: t, score: Math.round(score * 100) / 100, reasons: [...new Set(reasons)].slice(0, 4), availability: status, episode, runtimeMinutes });
  }
  out.sort((a, b) => b.score - a.score || a.title.title.localeCompare(b.title.title));
  // Light shuffling inside near-equal bands keeps results fresh without hiding the best picks.
  const head = out.slice(0, limit * 3);
  const jittered = head.map((r) => ({ r, k: r.score + rng() * 0.8 })).sort((a, b) => b.k - a.k).map((x) => x.r);
  return jittered.slice(0, limit);
}

/** Random pick from everything that satisfies the constraints (not just the top scorers). */
export function randomPick(c: Criteria, ctx: WywContext, rng: Rng = Math.random): WywResult | undefined {
  const pool = whatToWatch(c, ctx, 10000, () => 0.5);
  return pick(shuffle(pool, rng), rng);
}

export function applyPreset(base: Criteria, p: Preset): Criteria { return { ...defaultCriteria(), services: base.services, languages: base.languages, strictStreaming: base.strictStreaming, ...p.criteria }; }
