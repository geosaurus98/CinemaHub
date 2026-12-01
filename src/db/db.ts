import Dexie, { type Table } from 'dexie';
import { z } from 'zod';
import { LibraryEntrySchema, TitleSchema, type Availability, type EpisodeProgress, type Feedback, type LibraryEntry, type Title } from '@/lib/types';

export interface KvRow { key: string; value: unknown }
export type StoredAvailability = Availability;

/** Local-first store. Personal data (library, episodes, feedback, kv) never leaves the device unless the user exports it. */
export class CinemaDB extends Dexie {
  library!: Table<LibraryEntry, string>;
  episodes!: Table<EpisodeProgress, string>;
  feedback!: Table<Feedback, string>;
  titles!: Table<Title, string>; // cached provider results and import stubs
  availability!: Table<StoredAvailability, string>;
  kv!: Table<KvRow, string>;

  constructor(name = 'cinemahub') {
    super(name);
    this.version(1).stores({
      library: 'titleId, addedAt',
      episodes: 'key, titleId',
      feedback: 'titleId',
      titles: 'id, kind, year',
      availability: 'titleId',
      kv: 'key',
    });
  }
}

let shared: CinemaDB | null = null;
export const getDb = () => (shared ??= new CinemaDB());

export async function kvGet<T>(db: CinemaDB, key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : fallback;
}
export const kvSet = (db: CinemaDB, key: string, value: unknown) => db.kv.put({ key, value });

// ───────────── backup & restore ─────────────

export const BACKUP_VERSION = 1;

const FeedbackSchema = z.object({ titleId: z.string(), kind: z.enum(['interested', 'not_interested', 'seen', 'later']), at: z.string() });
const EpisodeProgressSchema = z.object({ key: z.string(), titleId: z.string(), season: z.number(), episode: z.number(), watchedAt: z.string().nullable() });
const AvailabilitySchema = z.object({
  titleId: z.string(), region: z.string(), source: z.string(), sourceUrl: z.string().optional(), updatedAt: z.string(),
  offers: z.array(z.object({ service: z.string(), type: z.enum(['subscription', 'free', 'ads', 'rent', 'buy']), url: z.string().optional() })),
});

export const BackupSchema = z.object({
  app: z.literal('cinemahub'),
  version: z.number().int().min(1).max(BACKUP_VERSION),
  exportedAt: z.string(),
  library: z.array(LibraryEntrySchema),
  episodes: z.array(EpisodeProgressSchema),
  feedback: z.array(FeedbackSchema),
  titles: z.array(TitleSchema),
  availability: z.array(AvailabilitySchema).default([]),
  kv: z.array(z.object({ key: z.string(), value: z.unknown() })),
});
export type Backup = z.infer<typeof BackupSchema>;

export async function createBackup(db: CinemaDB, now = new Date()): Promise<Backup> {
  const [library, episodes, feedback, titles, availability, kv] = await Promise.all([
    db.library.toArray(), db.episodes.toArray(), db.feedback.toArray(), db.titles.toArray(), db.availability.toArray(), db.kv.toArray(),
  ]);
  return { app: 'cinemahub', version: BACKUP_VERSION, exportedAt: now.toISOString(), library, episodes, feedback, titles, availability, kv };
}

export type RestoreResult = { ok: true; counts: Record<string, number> } | { ok: false; error: string };

/**
 * Validates the whole file *before* touching the database, then applies it in one transaction, so a corrupt or
 * wrong-version backup can never leave the user with a half-restored library.
 */
export async function restoreBackup(db: CinemaDB, json: unknown, mode: 'replace' | 'merge' = 'replace'): Promise<RestoreResult> {
  const parsed = BackupSchema.safeParse(json);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: `This is not a valid CinemaHub backup (${i?.path.join('.') || 'file'}: ${i?.message ?? 'invalid'}).` };
  }
  const b = parsed.data;
  try {
    await db.transaction('rw', [db.library, db.episodes, db.feedback, db.titles, db.availability, db.kv], async () => {
      if (mode === 'replace') await Promise.all([db.library.clear(), db.episodes.clear(), db.feedback.clear(), db.titles.clear(), db.availability.clear(), db.kv.clear()]);
      await db.library.bulkPut(b.library);
      await db.episodes.bulkPut(b.episodes);
      await db.feedback.bulkPut(b.feedback);
      await db.titles.bulkPut(b.titles);
      await db.availability.bulkPut(b.availability);
      await db.kv.bulkPut(b.kv);
    });
  } catch (e) { return { ok: false, error: `Restore failed and nothing was changed: ${e instanceof Error ? e.message : String(e)}` }; }
  return { ok: true, counts: { library: b.library.length, episodes: b.episodes.length, feedback: b.feedback.length, titles: b.titles.length } };
}

/** Merge strategy used by cloud sync/import: keep whichever entry has more viewings, union lists/tags. */
export function mergeEntries(a: LibraryEntry, b: LibraryEntry): LibraryEntry {
  const views = [...a.views];
  for (const v of b.views) if (!views.some((x) => x.id === v.id || (v.date && x.date === v.date))) views.push(v);
  return { ...a, lists: [...new Set([...a.lists, ...b.lists])], customLists: [...new Set([...a.customLists, ...b.customLists])], tags: [...new Set([...a.tags, ...b.tags])], views, rating: a.rating ?? b.rating, notes: a.notes || b.notes, priority: Math.max(a.priority, b.priority) };
}
