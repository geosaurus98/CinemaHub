# Roadmap: accurate status

Legend: ✅ done & tested · 🟡 partial / needs live provider · ⏳ not done

## Phase 1: shell, search, metadata, lists, ratings, history, import, persistence
- ✅ Responsive shell (sidebar / bottom nav), dark & light, keyboard shortcuts, global search, PWA manifest + service worker
- ✅ Film & TV pages with provenance; missing data shown as *unknown*; ratings per provider; trailers; availability panel
- ✅ Lists (6 built-ins + custom), tags, notes, priority, personal ratings (0.5 steps), multiple viewings, feedback
- ✅ Import: movie_manager JSON/CSV, Movies CSVs, Letterboxd, IMDb, CinemaHub CSV; CSV/JSON export; backup/restore
- 🟡 Live search/metadata via TMDB/TVmaze: implemented, fixture-tested, **not run against live APIs**

## Phase 2: analytics, recommendations, people, franchises, rankings
- ✅ Statistics (all listed metrics), monthly/annual summaries, period comparison, Wrapped
- ✅ Explainable recommendations with editable taste profile, feedback, diversity, rewatch control
- ✅ People pages: filmography, timeline, collaborators, genres, completion progress, collaboration network, shortest connection
- 🟡 People biography/awards/box office: biography via TMDB, awards via OMDb/Wikidata, only when connected
- ✅ Franchises: release & documented story order, runtime, progress, per-provider ratings, box office with unknowns listed
- ✅ Rankings: tier lists (drag + tap), Elo head-to-head, scopes (films, TV, actors, directors, franchises, soundtracks, animated, genre, decade, year)

## Phase 3: streaming, calendar, group nights, comparisons
- ✅ Side-by-side film comparison (`/movies/compare`): per-provider rows, unknown ≠ zero, no winner on box office
- 🟡 Availability: TMDB/JustWatch for NZ with service aliasing, access types, source link, timestamps, staleness; needs a key. Services without data degrade to "unknown"
- ⏳ "Leaving services": not offered, because no supported provider publishes expiry dates
- ✅ Release calendar (episodes of tracked series always; films when TMDB connected)
- ✅ Group nights: serverless sessions, share links, anonymous votes, vote-code merge, constraints, ranked matches, random from accepted

## Phase 4: games, networks, summaries, sync
- ✅ Daily challenge (deterministic by NZ date), 7 game types, difficulty, streaks, personal bests, stats
- 🟡 Poster-crop game: implemented, disabled until licensed artwork is available
- ✅ Collaboration network (force layout + accessible list)
- ⏳ Optional authenticated cross-device sync (backup/merge-restore is the supported path today)

## Known limitations
- Demo catalogue is small (120 films) and its scores are illustrative.
- TV cast changes by season are not available from the chosen sources.
- Tier-list drag-and-drop uses native HTML5 DnD (desktop); phones use tap-to-place.
- Offline: previously viewed provider responses and all personal data are available; search and live providers need a connection.
- Not yet audited with a screen reader; charts have text alternatives and the network has a list view.

## Next
TMDB-backed re-matching of imported local titles · optional sync · Docker image · accessibility audit.
