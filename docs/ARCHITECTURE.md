# Architecture

Next.js 15 (App Router), React 19, strict TypeScript, Tailwind v4, Dexie/IndexedDB, Recharts, d3-force, Zod, Vitest, Playwright.

```
src/
  lib/          PURE logic, no I/O, no React. Everything below is unit-tested.
    types.ts        Zod schemas: Title, Credit, Episode, LibraryEntry, Settings…
    catalog.ts      in-memory index: search, filmography, related titles
    matching.ts     title normalisation + fuzzy matching (ids → exact → ±1 year → typo-tolerant)
    importers.ts    format detection + parsers + idempotent merge into the library
    library.ts      list/rating/viewing operations, CSV export
    stats.ts        viewing statistics, streaks, period comparison, Wrapped
    recommend.ts    explainable taste profile + scoring + diversity
    wyw.ts          "What should I watch?" constraints, presets, random pick
    ranking.ts      Elo pairwise ranking, tier lists, ranking scopes
    episodes.ts     episode progress, season completion, rating heatmap
    franchise.ts    release/story order, runtime, box office (missing ≠ zero)
    graph.ts        shortest connection (BFS), collaborators, ego network, completion challenges
    group.ts        group nights: serverless sessions, anonymous votes, ranked matches
    games.ts        quiz generators, daily seed, streak/stats
    dashboard.ts    home cards: layout, on-this-day, continue watching…
    dates.ts        Pacific/Auckland date keys, DST-safe arithmetic, en-NZ formatting
    client.ts       network-then-cache loaders with offline fallback
  providers/    Server-side adapters: http.ts (cache, rate limit, retry, timeout, Zod validation), tmdb.ts, secondary.ts (OMDb, TVmaze, Wikidata)
  server/       provider singletons, error mapping, per-IP limiter
  app/api/      thin route handlers over adapters (keys stay server-side)
  db/           Dexie schema, backup/restore (validate-then-transaction)
  data/         DEMO catalogue (clearly labelled)
  components/   presentation; app/ pages
```

## Key decisions

- **Local-first.** Personal data never leaves the device. Cross-device movement is by backup file (or merge restore); there is no account system. The `mergeEntries` primitive exists for a future optional sync.
- **Provider isolation.** Adapters return the same typed `Title`, each carrying `provenance` (source, fetch time, canonical ids). Primary metadata is TMDB; OMDb/TVmaze/Wikidata are secondary and optional. Enrichment failures degrade to warnings, never errors.
- **Unknown is not zero.** TMDB's `0` budget/revenue/runtime becomes `undefined`; OMDb `N/A` is dropped; absent availability is "unknown", not "not available". Franchise box office lists titles with no figure rather than zero-filling.
- **Ratings stay separate.** External ratings are a list per provider and scale (TMDB /10, RT % …). Nothing averages across providers; averages within a franchise are per-provider. Revenue is never used as a quality signal.
- **Recommendations are deterministic and transparent.** Score = sum of named components (genre/director/cast/decade affinity, quality, watchlist, franchise continuation, novelty, feedback, user overrides). Affinities are centred on a 6.5/10 rating and shrunk by evidence (add-2 smoothing). Diversity uses a greedy MMR-style penalty. The learned profile is displayed and editable (boost/mute). Watched/dismissed titles are excluded unless rewatches are requested.
- **Dates.** All dates are `YYYY-MM-DD` keys in Pacific/Auckland. Imported "watched" flags have no date, so they are *undated viewings*: they count in totals but are excluded from period views, and the UI says so.
- **Backups are safe.** Files are fully validated with Zod before a single transaction mutates the DB.
- **Group nights without accounts.** Session state is a base64url JSON in the URL *fragment* (never sent to a server); each person exports a "vote code" that the host merges. Results are aggregate-only.
- **Offline.** Service worker caches the shell and viewed provider responses (stale-while-revalidate); IndexedDB holds all personal data and cached titles.

## Security notes

API keys are server env vars; route handlers validate ids; the SPARQL query only interpolates a regex-validated IMDb id; CSV export neutralises formula injection; imports are size-limited and parsed in-browser; YouTube trailers use the privacy-enhanced `youtube-nocookie.com` domain, loaded on click.
