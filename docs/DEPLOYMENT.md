# Deployment & installation

## Windows PC (local)
1. Install Node.js 20+.
2. `npm install && npm run build && npm start` → http://localhost:3000.
3. In Edge/Chrome use **Install app** (address bar) for a standalone window.
4. Keys (optional): copy `.env.example` to `.env.local` before `npm run build`.

## Phone
The app is a PWA. Host it (below), open it in Chrome/Safari, then **Add to Home Screen**. Data stays on that device; move it
between devices with **Settings → Download backup / Restore** (or Merge).

## Hosting
The app needs a Node runtime for the `/api/*` provider proxy (it cannot be a pure static export if you want live data).
- **Vercel / Netlify / Cloud Run / any Node host:** `npm run build`, run `next start` (or use the platform's Next.js adapter). Set `TMDB_API_READ_TOKEN`, `OMDB_API_KEY`, `CINEMAHUB_REGION=NZ` as environment variables.
- **Docker:** `node:22-alpine`, copy the repo, `npm ci && npm run build`, `CMD ["npm","start"]`, expose 3000.
- **No keys / static hosting:** the UI works entirely on the demo catalogue and your imported data; the provider routes simply report "not configured".

Notes: HTTPS is required for the service worker (localhost is exempt). The per-IP limiter on `/api/*` is in-memory per instance;
put a CDN/WAF in front for public deployments. Use a single-user deployment: there is no authentication, because the server
stores no personal data, but your TMDB/OMDb quota is shared by anyone who can reach it. Put it behind your own access control if public.

## CI
`npm run check` (typecheck, unit tests, build) then `npm run test:e2e`.
