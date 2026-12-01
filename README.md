# CinemaHub

A personal film and television discovery, tracking and analytics app: part IMDb (discovery), part Letterboxd (personal log),
part JustWatch (where to watch in NZ) and part NBA Stats Hub (analytical depth). **Local-first**: your library lives in
your browser (IndexedDB) on your phone or PC, works offline, and is never uploaded.

> **Status: v0.1.** Phases 1–4 of the brief are implemented to the level described in [`docs/ROADMAP.md`](docs/ROADMAP.md), which
> is explicit about what is done, partial, and not done. Live provider adapters are covered by fixture-based tests but have
> **not been exercised against the live APIs** (no keys / no network in the build environment); see
> [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md).

## Quick start

```bash
npm install
npm run dev            # http://localhost:3000
```

With no configuration the app runs on a clearly-labelled **demonstration catalogue** (120 real films with hand-entered basics
and *illustrative* scores, plus 3 *fictional* TV series). Open **Home → Load sample data** to populate a sample viewing history
(tagged `sample-data`, removable in one click), or **Settings → Import** to bring in your own collection.

### Connect real data (optional, server-side)

```bash
cp .env.example .env.local
# TMDB_API_READ_TOKEN=...   metadata, images, trailers, trending/upcoming, NZ watch providers
# OMDB_API_KEY=...          IMDb / Rotten Tomatoes / Metacritic ratings
```

Keys are read only by the Next.js server and never reach the browser. TVmaze and Wikidata need no key.
TMDB attribution and JustWatch attribution are shown in Settings → About.

## Importing your existing collection

**Settings → Import my collection** auto-detects the format. No re-entry, originals are never modified.

| Source | File | Notes |
|---|---|---|
| Python `movie_manager` | `movies.json` or its CSV | `watched` → Watched (one undated viewing); unwatched → Want to watch. Legacy genres normalised (`Animated`→Animation, `Kids and Family`→Family). Series kept as a franchise. |
| `Movies/movie_data.csv` | CSV | The `Rating` column is an **age classification** (PG-13, R…), imported as such, never as a personal score. Space-separated genres are split around multi-word genres. |
| `Movies/Movie_List.csv` | CSV | Dates (NZ day/month order), rating, rewatch count, directors, runtime, tags, notes, IMDb/TMDb ids. |
| Letterboxd | `diary.csv`, `ratings.csv`, `watched.csv`, `watchlist.csv` | Official export. Half-star ratings are doubled to /10. |
| IMDb | ratings / watchlist CSV | Official export. TV episodes are skipped. Date rated is used as the viewing date (flagged). |
| CinemaHub | CSV export, JSON backup | Round-trips. |

Titles not found in the catalogue are kept as local titles (nothing is dropped) and are matched to real metadata when you
connect TMDB. Import is idempotent: re-importing never duplicates viewings, and existing ratings win unless you opt in.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | strict TypeScript |
| `npm test` | Vitest (137 tests: imports, matching, stats, recommendations, rankings, episodes, providers, offline, backup, groups, games) |
| `npm run test:e2e` | Playwright (12 flows; builds and serves on :3100). Set `CHROMIUM_PATH` to use a specific browser binary |
| `npm run check` | typecheck + unit tests + production build |

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): layers, data model, recommendation logic, decisions
- [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md): provider capabilities, licences, attribution, verification status
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): running on your PC, phone install (PWA), hosting
- [`docs/ROADMAP.md`](docs/ROADMAP.md): accurate feature status and what is next
