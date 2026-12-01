# Data sources: capabilities, licensing, verification

> **Verification status.** The build environment had **no outbound access to these APIs and no API keys**, so every adapter is
> verified against *recorded-shape fixtures and mocked fetch* (`tests/providers.test.ts`: validation, retry/Retry-After,
> caching, rate limiting, timeouts, zero-as-unknown, N/A handling, region mapping). The capability and licence notes below are
> from the providers' published documentation as understood at build time and **should be re-checked** against current terms
> before relying on them. First live run: set the keys, open a title, and watch the Settings → Data sources panel.

| Provider | Used for | Key | Terms & attribution (as documented) |
|---|---|---|---|
| **TMDB** (primary) | search, film/TV metadata, credits, images, release classifications, trailers (YouTube keys), trending, upcoming, **watch providers** | v4 read token | Free for personal / non-commercial use; commercial use needs a licence. Must show: "This product uses the TMDB API but is not endorsed or certified by TMDB." Images from `image.tmdb.org`. Reasonable rate limiting required (adapter caps at 20 req/s with caching). |
| **TMDB watch/providers** | NZ availability (subscription, free, ads, rent, buy) with deep link | same | Data is supplied by **JustWatch**: attribution required ("Streaming data provided by JustWatch"). Per-region; a missing region means *unknown*. TMDB does not publish expiry dates, so "leaving soon" is **not** offered. |
| **OMDb** | IMDb rating & votes, Rotten Tomatoes %, Metacritic, awards summary | key | Free tier ≈ 1,000 requests/day for personal use; attribute OMDb. Keyed by IMDb id. |
| **TVmaze** | keyless TV search, full episode lists/air dates, cast, episode ratings | none | CC BY-SA 4.0: attribution + link required. ≈ 20 calls / 10 s per IP (adapter uses ≈1.5 req/s). |
| **Wikidata** | awards (P166), cross-ids via IMDb id (P345) | none | CC0. Needs a descriptive User-Agent (set). Coverage is uneven: empty = "no data", never "no awards". |
| Trailers | TMDB `videos` → YouTube embed | none | Official YouTube embed (`youtube-nocookie`), click-to-load; demo titles only get a clearly-labelled *search link*. |

## Streaming services (NZ)

Netflix, Disney+, Prime Video, Neon, TVNZ+, ThreeNow, Apple TV, Stan and others are recognised **by name aliasing** of whatever
TMDB/JustWatch reports (`SERVICE_ALIASES`); unknown providers are kept verbatim. None of these services offers a public
catalogue API, and JustWatch has no public API/permits no scraping, so TMDB's watch-provider endpoint is the only integration used.
Alternatives worth evaluating (not implemented, need accounts/fees and terms review): Movie of the Night "Streaming Availability" API, Watchmode.

## Not used, by design

- **IMDb, Letterboxd, JustWatch**: not scraped (terms). Use their official data exports (Letterboxd diary/ratings/watched/watchlist; IMDb ratings/lists CSV), which the importer reads.
- **Awards datasets**: there is no official Academy/BAFTA API; Wikidata is the practical open source. Dedicated datasets (e.g. community Oscars CSVs) could be bundled later after licence review.
- **Posters / quiz imagery**: only provider-supplied TMDB images are used; the poster-crop game is disabled until TMDB is connected. No clips or scripts are bundled.

## Demonstration dataset

`src/data/demoFilms.ts` is hand-entered: real films with year, runtime, director, principal cast, genres, plus *illustrative*
`demo` scores and approximate budget/revenue for a few titles (so "unknown" handling is exercised). It is labelled in the UI
and never mixed with real ratings. `src/data/demoTv.ts` generates **fictional** series (labelled) so no episode data is
invented about real programmes. Your own watch history is never committed to this repository.
