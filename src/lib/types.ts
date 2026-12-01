import { z } from 'zod';

/** Where a piece of data came from. Every Title carries provenance so ratings and figures are never anonymous. */
export const ProvenanceSchema = z.object({
  source: z.enum(['demo', 'tmdb', 'tvmaze', 'omdb', 'wikidata', 'import', 'user']),
  fetchedAt: z.string().optional(),
  ids: z.record(z.string(), z.string()).default({}),
  url: z.string().optional(),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

/** Ratings from different providers are kept separate; scores are never averaged across providers. */
export const ExternalRatingSchema = z.object({
  provider: z.string(), // 'tmdb' | 'imdb' | 'rottentomatoes' | 'metacritic' | 'demo' ...
  score: z.number(),
  scale: z.number().default(10), // 10 for tmdb/imdb, 100 for RT/Metacritic
  votes: z.number().optional(),
});
export type ExternalRating = z.infer<typeof ExternalRatingSchema>;

export const CreditSchema = z.object({
  personId: z.string(),
  name: z.string(),
  character: z.string().optional(),
});
export type Credit = z.infer<typeof CreditSchema>;

export const EpisodeSchema = z.object({
  season: z.number(),
  number: z.number(),
  title: z.string(),
  overview: z.string().optional(),
  airDate: z.string().optional(), // YYYY-MM-DD
  runtime: z.number().optional(),
  rating: z.number().optional(), // 0-10, provider rating
  ratingProvider: z.string().optional(),
});
export type Episode = z.infer<typeof EpisodeSchema>;

export const SeasonSchema = z.object({
  number: z.number(),
  name: z.string().optional(),
  episodes: z.array(EpisodeSchema),
});
export type Season = z.infer<typeof SeasonSchema>;

export const TitleKindSchema = z.enum(['movie', 'tv']);
export type TitleKind = z.infer<typeof TitleKindSchema>;
export const TvFormatSchema = z.enum(['series', 'miniseries', 'documentary']);

export const TitleSchema = z.object({
  id: z.string(),
  kind: TitleKindSchema,
  title: z.string(),
  originalTitle: z.string().optional(),
  year: z.number().int().optional(),
  releaseDate: z.string().optional(),
  overview: z.string().optional(),
  tagline: z.string().optional(),
  genres: z.array(z.string()).default([]),
  runtime: z.number().optional(), // minutes; episodes use per-episode runtime
  certification: z.object({ region: z.string(), value: z.string() }).optional(),
  countries: z.array(z.string()).default([]),
  languages: z.array(z.string()).default([]), // ISO 639-1
  directors: z.array(CreditSchema).default([]),
  writers: z.array(CreditSchema).default([]),
  cast: z.array(CreditSchema).default([]),
  companies: z.array(z.string()).default([]),
  /** Optional: absent means "unknown", never zero. USD. */
  budget: z.number().optional(),
  revenue: z.number().optional(),
  ratings: z.array(ExternalRatingSchema).default([]),
  awards: z.array(z.string()).optional(),
  collectionId: z.string().optional(),
  collectionOrder: z.number().optional(), // release order within collection
  storyOrder: z.number().optional(), // chronological story order where documented
  poster: z.string().optional(),
  backdrop: z.string().optional(),
  hue: z.number().default(210), // used to render generated artwork when no image URL exists
  tvFormat: TvFormatSchema.optional(),
  status: z.string().optional(),
  seasons: z.array(SeasonSchema).optional(),
  provenance: ProvenanceSchema,
});
export type Title = z.infer<typeof TitleSchema>;

export const CollectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  storyOrderNote: z.string().optional(),
  universe: z.string().optional(),
});
export type Collection = z.infer<typeof CollectionSchema>;

export interface Person {
  id: string;
  name: string;
  bio?: string;
  born?: string;
}

// ---- personal data ----

export const LIST_KEYS = ['want', 'watching', 'watched', 'favourite', 'rewatch', 'abandoned'] as const;
export type ListKey = (typeof LIST_KEYS)[number];
export const LIST_LABELS: Record<ListKey, string> = {
  want: 'Want to watch',
  watching: 'Currently watching',
  watched: 'Watched',
  favourite: 'Favourites',
  rewatch: 'Watch again',
  abandoned: 'Abandoned',
};

export const ViewSchema = z.object({
  id: z.string(),
  date: z.string().nullable(), // YYYY-MM-DD in Pacific/Auckland, null = undated (e.g. imported "watched" flag)
  rating: z.number().min(0).max(10).optional(),
  service: z.string().optional(),
  note: z.string().optional(),
});
export type View = z.infer<typeof ViewSchema>;

export const LibraryEntrySchema = z.object({
  titleId: z.string(),
  lists: z.array(z.enum(LIST_KEYS)).default([]),
  customLists: z.array(z.string()).default([]),
  rating: z.number().min(0).max(10).nullable().default(null),
  priority: z.number().int().min(0).max(3).default(0), // 0 none .. 3 high
  tags: z.array(z.string()).default([]),
  notes: z.string().default(''),
  addedAt: z.string(), // ISO instant
  views: z.array(ViewSchema).default([]),
});
export type LibraryEntry = z.infer<typeof LibraryEntrySchema>;

export const FeedbackKindSchema = z.enum(['interested', 'not_interested', 'seen', 'later']);
export type FeedbackKind = z.infer<typeof FeedbackKindSchema>;
export interface Feedback { titleId: string; kind: FeedbackKind; at: string }

export interface EpisodeProgress { key: string; titleId: string; season: number; episode: number; watchedAt: string | null }

export const DASHBOARD_CARDS = [
  'trending', 'recommended', 'recent', 'continue', 'upcoming', 'recentWatchlist', 'topUnwatched',
  'newStreaming', 'leaving', 'stats', 'onThisDay', 'trivia', 'milestones',
] as const;
export type DashboardCardId = (typeof DASHBOARD_CARDS)[number];

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  region: string;
  services: string[];
  dashboard: { id: DashboardCardId; enabled: boolean }[];
  /** user-editable recommendation preference overrides */
  prefs: { boostGenres: string[]; muteGenres: string[]; boostPeople: string[]; mutePeople: string[]; allowRewatches: boolean };
  hasSeenWelcome: boolean;
  useDemo: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  region: 'NZ',
  services: [],
  dashboard: DASHBOARD_CARDS.map((id) => ({ id, enabled: true })),
  prefs: { boostGenres: [], muteGenres: [], boostPeople: [], mutePeople: [], allowRewatches: false },
  hasSeenWelcome: false,
  useDemo: true,
};

export const STREAMING_SERVICES = [
  'Netflix', 'Disney+', 'Prime Video', 'Neon', 'TVNZ+', 'ThreeNow', 'Apple TV', 'Stan', 'YouTube', 'Google Play', 'Other',
] as const;

export type AccessType = 'subscription' | 'free' | 'ads' | 'rent' | 'buy';
export interface Availability {
  titleId: string;
  region: string;
  offers: { service: string; type: AccessType; url?: string }[];
  source: string; // e.g. 'tmdb/justwatch'
  sourceUrl?: string;
  updatedAt: string;
}
