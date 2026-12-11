# Bronco Pickup — web app

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript 5.9 · Tailwind CSS 4 · Supabase (local stack via CLI 3.0).
Project status and plan: `../docs/progress-checklist.md`, `../docs/implementation-plan.md`.

## Requirements

- Node.js 24 LTS (`.nvmrc`; `engines` enforces `>=24 <25`) and npm 11.
- Docker Desktop running (for the local Supabase stack). Database guide: [`supabase/README.md`](supabase/README.md).

## Setup

```bash
cd app
npm ci
npm run db:start             # local Supabase (first run downloads images)
npm run env:local            # writes .env.local from `npm run db:status` (or copy .env.example and fill it in)
npm run dev                  # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint (zero warnings allowed) |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Vitest unit/component tests |
| `npm run test:coverage` | Unit tests with V8 coverage |
| `npm run test:e2e` | Playwright (builds and serves on port 3100; run `npx playwright install chromium` once). Needs the local Supabase stack and `.env.local`: the auth tests register, confirm via Mailpit, sign in and out. Test accounts `bp-e2e-*@cpp.edu` are deleted afterwards. |
| `npm run check` | lint + typecheck + unit tests + build |
| `npm run db:start` / `db:stop` / `db:status` | Local Supabase stack |
| `npm run db:reset` | Rebuild the local database from migrations |
| `npm run db:types` | Regenerate `src/data/database.types.ts` |
| `npm run env:local` | Write `.env.local` for the running local stack (never overwrites; `--force` to replace) |
| `npm run db:seed` | Local-only demo accounts and games across five sports (needs `LOCAL_SEED_PASSWORD`) |
| `npm run test:db` | Database integration tests: RLS, RPCs, constraints, 20-student race (local stack only) |

## Source layout (layers)

```
src/
  app/            Presentation: routes, layouts, route handlers (src/app/api/*)
  components/     Presentation: ui/ primitives, layout/ shell, games/ cards
  features/       Feature-specific presentation (preview/ = labeled sample data only)
  application/    Use cases, DTOs, error contract (no React/DB imports)
  domain/         Pure rules: vocabulary, lifecycle (no React/Next/Supabase imports)
  data/           Supabase adapters (typed client, cookie-based server client, auth gateway, RPC repositories, error mapping, generated types)
  server/         Server-only composition root: trusted session helpers (getViewer, requireSignedIn, recovery marker)
  proxy.ts        Request proxy: refreshes the Supabase session cookies, early redirect for protected routes
  config/         Environment validation: env.public.ts (browser-safe), env.server.ts (server-only)
  lib/            Small pure helpers (campus time, contrast, cn)
```

Database: `supabase/migrations/` (schema, RLS, RPCs, storage), tests in `tests/db/`.

Rules: pages call application services; domain modules stay framework-free; database access lives only in `src/data/`; the secret key is read only in `server-only` modules and never used for ordinary student requests.

## Accounts (Stage 3, FR-01)

- Pages: `/register`, `/sign-in`, `/forgot-password`, `/reset-password`, `/auth/confirm` (email-link landing page with a confirm button) and `/auth/callback` (PKCE fallback).
- Forms post to Server Actions in `src/features/auth/actions.ts`; Next.js accepts them only from the same origin. Use cases are in `src/application/auth.ts`, the Supabase adapter in `src/data/auth-gateway.ts`.
- Who is signed in is decided only on the server (`src/server/session.ts`), by validating the session cookie with Supabase Auth on every request. Protected pages: `/games/new`, `/games/[id]/edit`, `/games/[id]/room`, `/my-games`, `/profile`, and `/admin/reports` (administrators only, role from the profile row).
- Only addresses ending exactly in `@cpp.edu` can register, and the email must be confirmed before sign-in. This checks the address format and inbox access; it is not official university sign-in.
- Locally, confirmation and reset emails arrive in Mailpit: http://127.0.0.1:54324.

## Profiles and avatars (Stage 4, FR-02)

- `/profile`: display name, short bio, preferred sports with one skill level each, and an optional photo (initials otherwise). The email is shown read-only to its owner; the role is never editable.
- Forms post to Server Actions in `src/features/profile/actions.ts`. Use cases are in `src/application/profile.ts`, the Supabase adapter in `src/data/profile-repository.ts`.
- Photos are decoded and re-encoded on the server with `sharp` (`src/data/avatar-image.ts`): JPEG/PNG/WebP up to 2 MB in, a 512×512 WebP with no EXIF/GPS metadata out.
- Photos are served to signed-in students only, by `GET /api/avatars/<user id>/<file>.webp`. Use `<Avatar>` (`src/components/ui/avatar.tsx`) wherever a student is shown.

## Games: create and edit (Stage 5, FR-05/FR-06)

- `/games/new` creates a game; `/games/[id]/edit` edits it (organizer only, until it starts); `/games/[id]` shows the saved game.
- Forms post to Server Actions in `src/features/games/actions.ts`. Use cases are in `src/application/games.ts`, field rules in `src/domain/game-rules.ts`, campus time in `src/domain/campus-local-time.ts`; the database functions `create_game`/`update_game` check everything again.
- Times are entered and shown in campus time (America/Los_Angeles) on every device. Each create page has its own request id, so a retried submit can't publish twice; edits carry a version token, so a stale tab can't overwrite a newer save without asking.

## Discovery and details (Stage 6, FR-03/FR-04/FR-07)

- `/games` lists upcoming games for everyone (visitors see counts, signed-in students also see who hosts). Search covers title, sport and location; filters are sport, campus date, location, skill level and open spots. Everything is in the URL, so links, Back and Forward keep the search.
- The database function `list_games` does the filtering, counting, sorting and paging (`supabase/migrations/20261106000100_discovery.sql`). URL rules and cursors are in `src/domain/discovery-rules.ts`, the use case in `src/application/discovery.ts`, the adapter in `src/data/discovery-repository.ts`, the filter form and results in `src/features/discovery/`.
- Skill filter rule: choosing Beginner, Intermediate or Advanced also shows games open to all levels; choosing All levels shows only those.
- `/games/[id]` shows the full details; "Back to games" returns to the last search in this tab.
- Performance baseline (local only): `node scripts/discovery-baseline.mjs [games]` adds temporary games, times `list_games` through the API, prints the query plans and removes everything it added.
- Uptime check for a demo session (NFR-03): `BP_UPTIME_URL=<site> BP_UPTIME_OUT=<folder> node scripts/uptime/check.mjs` checks `/api/health/ready` once a minute for 30 minutes and logs every check. Steps: `docs/deployment-runbook.md` → "Before and during a demo".

## Join and leave (Stage 7, FR-08/FR-09)

- Signed-in students join and leave on `/games/[id]`. The organizer counts as a player and can't leave. Nobody can join or leave once the game starts.
- The page calls the Server Actions in `src/features/participation/actions.ts`; the use case is `src/application/participation.ts`. The only input is the game id: the database functions `join_game`/`leave_game` lock the game, decide who is joining from the session and re-check capacity, start time and status.
- A result is shown only after the server answers, and the page then re-reads the committed roster and counts. A retry after a lost response is safe: it never adds someone twice.
- Race and agreement tests: `tests/db/participation.test.ts` (plus the Stage 2 races in `tests/db/concurrency.test.ts`); browser tests: `e2e/participation.spec.ts`.

## My Games (Stage 8, FR-11)

- `/my-games` (signed-in students) shows every upcoming game you host or have joined, once each, in the same order as discovery (start time, campus time). **Hosting** (`/my-games?view=hosting`) shows only the games you organize. Each row says whether you're hosting or joined, who hosts it, and the committed player count and spots left, and links to the game.
- The database function `list_my_games` builds the schedule on every request from your own membership rows plus the games you organize (`supabase/migrations/20261107000100_my_games.sql`). Started and removed games drop out at once. The use case is `src/application/my-games.ts`, the adapter `src/data/my-games-repository.ts`, and the page parts are in `src/features/my-games/`.
- Join, leave, create and edit revalidate every page, so My Games is current on the next visit.
- Sign-in, email confirmation and sign-out end in a full page load (`src/features/auth/continue.tsx`, `src/features/auth/sign-out-form.tsx`), and `src/components/layout/auth-sync.tsx` reloads a tab whose account changed any other way. Next.js keeps visited pages mounted but hidden (Cache Components), so a client navigation would leave the previous student's pages in the document.
- Tests: `tests/db/my-games.test.ts`, the agreement checks in `tests/db/participation.test.ts`, and the browser tests in `e2e/my-games.spec.ts`.

## Quality checks and screenshots (Stage 9)

- `e2e/release.spec.ts`: the whole create → discover → join → My Games → leave workflow at 375, 768, 1024 and 1440 px, with layout checks (no horizontal scroll, off-screen, clipped or overlapping controls; alt text; labels) and axe on every screen, plus a keyboard-only run that checks the focus indicator. The layout checker lives in `e2e/support/layout.ts` and has its own self-test.
- `e2e/security.spec.ts`: personalized responses are `private`/`no-store` and never reach another account; a session that ends while pages are open can't write; no browser script contains the secret key.
- Screenshots for the Assignment 2 package: with the local stack seeded (`npm run db:reset && npm run db:seed`) and a production server on port 3100 (`npm run build && npm start -- -p 3100`), run `node --env-file=.env.local scripts/capture-screenshots.mjs <output folder>`. Each image gets a caption that says whether it shows local demo data, a real operation or a pending placeholder.
- Results: `../docs/acceptance-report.md`; what is pending: `../docs/implemented-vs-pending.md`.

## Health checks

- `GET /api/health` — liveness (server up). No config or secrets.
- `GET /api/health/ready` — readiness. 200 only when Supabase is configured and the database answers `health_check()` within 2 s; otherwise 503 with `supabase_config` / `database` status words (never values).

## Design preview

`/preview` shows reusable components with **clearly labeled sample data**. It is not linked from the main navigation and nothing on it is saved.
