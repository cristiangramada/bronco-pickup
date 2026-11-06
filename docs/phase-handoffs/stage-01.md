# Stage 1 Handoff — Foundation & accessible UI shell

Date: 2026-11-05 · Phase prompt: `implementation-prompts/01-foundation-and-ui-shell.md` · Status: **complete, awaiting approval for Stage 2**

## Completed work

- **Planning files:** `docs/implementation-plan.md`, `docs/progress-checklist.md` and the root `CLAUDE.md`. Git was initialized locally on `main` with no remote and nothing committed yet.
- **App scaffold** in `app/`: create-next-app 16.4.5 with TypeScript, Tailwind 4, ESLint, the `src/` directory and the App Router.
  - Dependencies are pinned to exact versions (`.npmrc` sets `save-exact` and `engine-strict`), with one `package-lock.json`.
  - Node `>=24 <25` is required (`app/.nvmrc`).
- **Layers:** `src/app` (routes), `src/components` (ui, layout, games), `src/features/preview`, `src/application` (`errors.ts` error contract, `dto.ts`), `src/domain` (`vocabulary.ts` from D03/D06, `game-status.ts` from D05), `src/config` (`env.public.ts`, plus `env.server.ts` guarded by `server-only`) and `src/lib` (campus time, contrast, `cn`). `src/data/` is created in Stage 2.
- **Environment:** `app/.env.example` (no secrets). Values are validated with zod and missing ones produce readable setup messages. `.env*` files are gitignored, except the example.
- **UI system** translated from `BroncoPickup-UI.html`:
  - `globals.css` holds the theme tokens.
  - Components: `Button`/`ButtonLink` (with a pending state), `Badge`/`Eyebrow`, `TextField`/`SelectField`/`TextAreaField` (label, help and error linked to the input), `Notice`, `EmptyState`, `LoadingBlock`, `ProgressBar`, `Dialog` (native `<dialog>`), `Icon` and `GameCard`.
  - Shell: desktop sidebar, sticky top bar, mobile bottom nav, a skip link, `aria-current` on the active nav item, an error boundary and a not-found page.
  - The account area shows "Not signed in". No sample identity appears anywhere.
- **Routes:**
  - `/` redirects to `/games`.
  - `/games` shows the hero plus an honest "not connected yet" notice and an empty state.
  - These show "not available yet" placeholders with the planned stage and FR number, and contain no forms: `/games/[id]`, `/games/[id]/edit`, `/games/[id]/room`, `/games/new`, `/my-games`, `/profile`, `/admin/reports`, `/sign-in`, `/register`, `/forgot-password`, `/reset-password`.
  - `/preview` is a component gallery with **labeled sample data** (`src/features/preview/sample-games.ts`). It isn't in the main navigation and saves nothing.
- **Health:** `GET /api/health` (liveness) and `GET /api/health/ready` (readiness: 503 until Supabase is configured; the database check is added in Stage 2). Neither echoes configuration values.
- **Tests and tooling:**
  - Vitest with jsdom and V8 coverage (`vitest.config.mts`).
  - Playwright with axe (`playwright.config.ts`, `e2e/shell.spec.ts`), running against a production build on port 3100.
  - GitHub Actions workflow at `.github/workflows/ci.yml`. It has not run, because there is no remote.
- **Docs:** `app/README.md` covers setup, scripts, layers and health endpoints.

## Decisions and deviations

- **Cache Components kept on** (`cacheComponents` and `partialPrefetching`, the Next 16 scaffold default and the planned default in the next major). Consequences:
  - Anything that reads the session or `usePathname()` on a dynamic route must sit behind `<Suspense>`.
  - Because of that, the nav highlights the active item about 300 ms after load. The links themselves are always present.
  - Stage 3 must read the auth-with-cache-components guide at `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`.
- **No group-level `loading.tsx`.** It made static pages briefly flash a skeleton. Add per-route loading states when real data fetching arrives.
- **Muted text darkened** from `#64746f` (reference) to `#5b6b66`. The original measured 4.55:1 on the canvas color, barely above AA; the new value is 5.20:1. All token pairs are checked in `src/lib/contrast.test.ts`.
- **Badminton** has no style in the UI reference, so it got a new purple gradient.
- **System fonts:** the Inter-first font stack uses installed fonts, with no Google Fonts download at build time.
- **Supabase env names** follow the current key model: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, plus server-only `SUPABASE_SECRET_KEY` for test and setup scripts only. Confirm this against CLI 3.x output in Stage 2.
- **`@types/node` 24** instead of the scaffold's 20, to match the runtime and satisfy vitest's peer dependency.
- **TypeScript 5.9.3** (scaffold default). TypeScript 7.0.2 exists, but Next 16.4.5 scaffolds with 5.x, so I didn't adopt it.
- Only Chromium is installed for Playwright. Firefox and WebKit are deferred to acceptance (NFR-09).

## Validation (actually executed, 2026-11-05, Windows 11, Node 24.18.0, npm 11.19.0)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` (lint → typecheck → unit tests → build) | exit 0: ESLint 0 warnings; typecheck clean; **42/42 Vitest tests** in 7 files; build produced 19 routes |
| `npx playwright test` (Chromium 1.65, production build) | **47/47 passed** |
| `grep -rl SUPABASE_SECRET_KEY .next/static` | 0 files (secret name absent from client bundle) |
| `sha256sum -c` against `PACKAGE_MANIFEST.txt` | all original files unchanged |
| `npm audit` | 8 moderate advisories (minimatch ReDoS through the ESLint/typescript-eslint toolchain, dev-only). Not fixed: the only fix is `--force` with breaking changes. Recheck later. |

What the Playwright tests cover:
- No horizontal overflow on 8 routes at 375, 768, 1024 and 1440 px.
- Zero critical or serious axe findings (WCAG 2.1 A/AA tags) on 8 routes. The first run caught a real contrast bug in the hero eyebrow, which I fixed.
- The skip link moves focus to the main content.
- The dialog closes on Escape and returns focus.
- Placeholders contain no `<form>`.
- `/` redirects to `/games`.
- Health endpoints don't leak configuration.

**Not covered yet:**
- Real Firefox, Safari and Edge.
- A manual screen-reader pass.
- A full keyboard walkthrough of every control (only the skip link and dialog are automated).
- The CI workflow run.

## Open issues and missing prerequisites

- **Docker Desktop isn't running** (the engine pipe isn't found). Stage 2 needs it for the local Supabase stack. The alternative is an authorized free hosted Supabase dev project.
- Nothing is committed to git yet. That waits for the user's go-ahead.
- npm audit advisories in dev tooling (see the table above).

## How to review

```bash
cd app
npm ci
npm run dev
```
Open http://localhost:3000. Resize to mobile width, press Tab to reach the skip link, and open `/preview` for the components.

## Next stage — Stage 2: Database & security (phase 02)

Prerequisites: Docker Desktop running, then the Supabase CLI added as a devDependency (`supabase` 3.0.0 on npm) and `npx supabase init` / `start` (this downloads Docker images).

Work:
- Migrations for profiles, games, participations, messages and reports, with constraints and the D06 vocabularies.
- RLS on every table.
- `create_game`, `update_game`, `join_game` and `leave_game` database functions using row locks.
- Profile bootstrap trigger and generated types.
- `src/data/` adapters.
- Database readiness in `/api/health/ready`.
- Integration tests: RLS bypass attempts, constraint rollback, and 20 simultaneous joins for the last spot.

## Addendum — decision review before Stage 2 (2026-11-05)

After Stage 1, the owner reviewed the proposed defaults one question at a time. The results are recorded as amendments **A01–A08 at the end of `docs/decision-log.md`**, and Stage 2 must build on them. Changes that affect the schema:
- Locations and sports become reference tables with a location→sport mapping that create/update enforce (A07: 4 locations, 13 sports).
- Game skill levels gain Advanced; profile skill uses Beginner/Intermediate/Advanced (A08).
- Visitors see counts only, never roster or organizer names. This must hold in RLS and safe read functions, not just the UI (A03).
- Passwords are 8–128 characters (A02). Email confirmation is required (A01).
- Games keep `updated_at` for the "Updated" note (A06). No cancellation (A05, a disclosed gap).

Also update `app/src/domain/vocabulary.ts` and the preview sample data to match A07/A08 in Stage 2.

Docker Desktop was confirmed running (engine 29.9.2) after this stage, so the Stage 2 prerequisite is met.
