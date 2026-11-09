# Bronco Pickup — acceptance report (Assignment 2 initial release)

Date: 2026-11-08 · Stage 9 · Branch `feat/stage-09-quality-package` (from `main` at `6da4a16`) · Phase prompt: `implementation-prompts/12-quality-and-acceptance.md`, parts relevant to the initial release.

Every result below was **measured** in this stage on the local stack. Nothing here was estimated, simulated or copied from another build. Criteria that need a deployment, real browsers, real participants or features that don't exist yet are **Pending**, not passed.

## Release recommendation

- **Assignment 2 initial release: ready to submit**, with the pending items disclosed (see [`implemented-vs-pending.md`](implemented-vs-pending.md)). FR-01–FR-09 and FR-11 work end to end with real persistence, authorization and concurrency control. Every executable local check passes.
- **Final project release: not ready.** FR-10 messaging and FR-12 moderation are not built. NFR-02, NFR-03, NFR-04, NFR-09 and NFR-11 have no evidence yet. NFR-01, NFR-05, NFR-06, NFR-08 and NFR-10 are verified only for the implemented scope.

## Environment

| | |
|---|---|
| Machine | Windows 11 Home (10.0.26200), one developer laptop |
| Runtime | Node.js 24.18.0, npm 11.19.0 |
| App | Next.js 16.4.5 production build (`next build` + `next start`), React 19.3, TypeScript 5.9.3 |
| Data | Local Supabase stack via Supabase CLI 3.0.0 in Docker 29.9.2 (PostgreSQL, Auth, Storage, Mailpit). No hosted project. |
| Browser automation | Playwright 1.65.0 with its bundled **Chromium 158.0.8127.18** only; axe-core 4.14.0 via `@axe-core/playwright` |
| Data sets | Tests create isolated throwaway accounts (`bp-e2e-*`, `bp-test-*`) and games and remove them afterwards. Screenshots use the labelled local demo seed (`npm run db:seed`: 4 accounts, 11 games). |

## Criteria

| Criterion | Result | Evidence (measured 2026-11-08) |
|---|---|---|
| FR-01 Registration and authentication | **Pass** | `e2e/auth.spec.ts` (register → Mailpit link → sign in → sign out, reset, tampered/revoked sessions); `tests/db/auth-flow.test.ts`, `auth-and-profiles.test.ts`; new unit tests for the account Server Actions, session helpers, request proxy and forms |
| FR-02 Profiles | **Pass** | `e2e/profile.spec.ts`, `tests/db/profiles.test.ts`, `storage.test.ts` |
| FR-03 Discovery, FR-04 Filtering | **Pass** | `e2e/discovery.spec.ts`, `tests/db/discovery.test.ts`; discovery step of `e2e/release.spec.ts` at four widths |
| FR-05 Creation, FR-06 Editing | **Pass** | `e2e/games.spec.ts`, `tests/db/game-management.test.ts` (incl. the new start-time race), `game-rpcs.test.ts` |
| FR-07 Details | **Pass** | `e2e/discovery.spec.ts`, `e2e/participation.spec.ts`, `tests/db/games-security.test.ts` |
| FR-08 Join/leave, FR-09 Capacity | **Pass** | `e2e/participation.spec.ts`, `tests/db/participation.test.ts`, `concurrency.test.ts` |
| FR-11 My Games | **Pass** | `e2e/my-games.spec.ts`, `tests/db/my-games.test.ts`; My Games steps of `e2e/release.spec.ts` |
| FR-10 Messaging | **Pending** | Not built (placeholder page). Messages are closed to every API role (`tests/db/participation.test.ts`). |
| FR-12 Reporting and moderation | **Pending** | Not built (placeholder page behind the administrator role check). |
| NFR-01 Responsive (375/768/1024/1440) | **Pass for the implemented workflow**; message step pending | `e2e/release.spec.ts`: create → discover → join → My Games → leave at each width, 11 screens per width, 0 layout problems (details below) |
| NFR-02 Performance | **Pending** | Not run. Needs a load test against a representative deployment. |
| NFR-03 Availability | **Pending** | Needs a deployment and once-per-minute checks during the demo sessions. |
| NFR-04 Usability (5 students) | **Pending** | No participants available; nothing collected or invented. |
| NFR-05 Accessibility | **Pass for the implemented workflow**; messaging screen pending | 0 serious/critical axe findings on 44 workflow screen checks (11 × 4 widths) plus the existing per-page axe tests; keyboard-only workflow at 375 and 1440 px with a visible focus indicator on every focused control |
| NFR-06 Security and authorization | **Pass for the implemented operations**; message/report authorization pending | Database bypass matrix in `tests/db/`; new `e2e/security.spec.ts` (cache isolation, auth expiry, secrets) |
| NFR-07 Concurrency and agreement | **Pass** | 3 rounds × 20 simultaneous API joins: exactly 1 succeeded each time; 20 parallel DB connections: 1; 25-student race through the use case: 1 joined, 24 told full; **58/58** cross-view agreement checks |
| NFR-08 Reliability (20 runs) | **Partial**; pending the message step and a fixed three-account run | 20 consecutive passing runs of the browser workflow (`--repeat-each=5 --workers=1` over four widths), two fresh accounts per run, committed rows asserted at each step |
| NFR-09 Browsers | **Pending** | Only Playwright Chromium 158 was used. Real Chrome, Edge, Firefox and Safari not tested. |
| NFR-10 Maintainability | **Pass for the implemented modules**; messaging module pending | Lint 0 warnings, typecheck clean, build OK; 432/432 unit, 237/237 database, 144/144 browser tests; coverage table below |
| NFR-11 Cost | **Pending (no hosted services yet)** | Local only, $0. No paid AI service at runtime (`app/package.json` dependencies). Hosted billing is checked at deployment. |

## Commands and results

All in `app/`, Docker Desktop running, after `npm run db:reset`.

| Command | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **432/432 unit tests** (42 files), production build of all routes |
| `npm run test:db` (with `--silent=false`) | **237/237** (16 files); `[participation] cross-view agreement checks passed: 58` |
| `npx playwright test` | **144/144**, run twice in a row on the final code (57 s and 59 s) |
| `npx playwright test e2e/release.spec.ts -g "whole workflow" --repeat-each=5 --workers=1` | **20/20** consecutive runs (4.8 min) |
| `npx playwright test e2e/security.spec.ts --repeat-each=5` | 15/15 |
| `npx vitest run --coverage` and `npx vitest run --config vitest.db.config.mts --coverage` (JSON reporters, merged per file) | table below |
| `supabase gen types typescript --local --schema public` diffed with `src/data/database.types.ts` | identical (the new migration changes no signature) |
| Secret-key value, `SUPABASE_SECRET_KEY`, `sb_secret_…` in `.next/static` | 0 / 0 / 0 files |
| Secret-key value in tracked and new repository files | 0 files; `app/.env.local` is ignored by Git (`app/.gitignore`) |
| After the final runs: test users, games, avatar objects, test triggers | 0 / 0 / 0 / 0; then `npm run db:seed` restored 4 demo accounts and 11 games |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–8 |

## Responsive layout and accessibility (NFR-01, NFR-05)

`e2e/release.spec.ts`, production build, Chromium. Viewports 375×812, 768×1024, 1024×768, 1440×900.

For each width, an organizer with a deliberately long display name creates a game through the form, reached from the header's Create button. A second student then:

1. opens Discover from the primary navigation and searches for the game;
2. opens it and joins;
3. finds it in My Games, opens it from there and leaves through the confirmation dialog;
4. sees an empty My Games.

The organizer's My Games is checked last. Committed rows are asserted at each step.

On each of the 11 screens per width (organizer: empty My Games, create form, details after publishing, own My Games; student: Discover, search result, details before and after joining, My Games, leave dialog, empty My Games):

- **Layout:** no horizontal page scroll; no visible control outside the viewport; no control whose own text is cut off; no two visible controls overlapping (the fixed mobile bar excluded); every `img` has `alt`; every form control has a label.
- **axe:** zero serious or critical findings for WCAG 2.0/2.1 A and AA, which includes text contrast.

| Width | Screens checked | Layout problems | Serious/critical axe findings |
|---|---|---|---|
| 375 | 11 | 0 | 0 |
| 768 | 11 | 0 | 0 |
| 1024 | 11 | 0 | 0 |
| 1440 | 11 | 0 | 0 |

- **The checks can fail:** a self-test injects a too-wide element, an off-screen button, a clipped button, two overlapping links, an unlabelled input and an image without alt into a real page. The checker reports all six.
- **Mutation check:** with the Stage 8 sidebar and details-page code temporarily restored, the spec fails:
  - sidebar name ends at x = 465 px against the sidebar's 234 px edge, at 768, 1024 and 1440;
  - at 375, Join is at y = 1347, below "About this game" at y = 936.
- **Keyboard only** (375 and 1440): sign in, Discover, search, open the game, Join, My Games, open it, Leave, confirm in the dialog. Done with Tab, typing and Enter only. Every element focused on the way has a ≥ 2 px outline or a focus ring. Committed rows are checked.
- **Not covered:** manual screen-reader passes; browsers other than Chromium.

## Coverage of the critical modules (NFR-10)

Statement coverage, measured 2026-11-08:

- **Unit:** Vitest unit/component suite.
- **Combined:** the unit suite plus the database integration suite (real local stack), merged per file.

Pages under `src/app/` are excluded from coverage (configured since Stage 1) and are exercised by the Playwright suite, which doesn't report coverage.

| Module (files) | Unit | Combined | Gate ≥ 80% |
|---|---|---|---|
| Authentication: `application/auth`, `domain/auth-rules`, `data/auth-gateway`, `data/supabase-proxy`, `server/session`, `proxy`, `features/auth/*`, `lib/full-load`, layout `auth-sync`/`require-auth`/`account-area` (21 files) | 81.4% | 88.2% (417/473) | Pass |
| Game creation and editing: `application/games`, `domain/game-rules`, `domain/campus-local-time`, `data/game-repository`, `data/game-dto`, `features/games/*` (9) | 86.1% | 94.8% (382/403) | Pass |
| Filtering and discovery: `application/discovery`, `application/keyset`, `domain/discovery-rules`, `data/discovery-repository`, `features/discovery/*` (7) | 82.0% | 86.0% (196/228) | Pass |
| Participation: `application/participation`, `features/participation/*` (3) | 98.6% | 98.6% (71/72) | Pass |
| My Games: `application/my-games`, `domain/my-games-rules`, `data/my-games-repository`, `features/my-games/*` (5) | 100% | 100% (61/61) | Pass |
| Messaging | n/a | n/a | **Pending** (not built) |

- **Authentication was at 57.7% before this stage.** The account Server Actions, server session resolution, request proxy and sign-in/register forms had no unit tests. Playwright exercised them, but it doesn't report coverage.
- **Added:**
  - `src/features/auth/actions.test.ts` (23 tests);
  - `src/server/session.test.ts` (9);
  - `src/data/supabase-proxy.test.ts` (6) and `src/proxy.test.ts` (3);
  - `src/features/auth/forms.test.tsx` (6).
- **What the new tests check:** off-site `next` values are refused; the recovery marker is bound to the user; cookies are cleared even when Auth is down; passwords are never echoed.
- **Lowest-covered files:** `require-auth.tsx` and `account-area.tsx` (async server components, 0% unit; covered in the browser), `confirm-link-form.tsx`, `forgot-password-form.tsx` and `reset-password-form.tsx` (0% unit; covered in `e2e/auth.spec.ts`).

## Concurrency and agreement (NFR-07)

Re-run on the final code (`tests/db/concurrency.test.ts`, `tests/db/participation.test.ts`, real local database, students' own sessions):

| Check | Result |
|---|---|
| 20 simultaneous joins for the last spot through PostgREST, 3 rounds | exactly 1 success per round; count never above capacity |
| 20 parallel database connections calling `join_game` at once | exactly 1 commit |
| 25 students through the application use case | 1 joined, 24 told the game is full; all views agree |
| Join vs leave on a full game (5 rounds, plus 10 joiners vs 2 leavers) | never over capacity; joins never outnumber freed spots |
| Capacity edits racing joins (3 rounds) | capacity never below attendance or exceeded |
| Joins/leaves and now **edits** waiting for the lock past kickoff | refused as started (database clock after the lock) |
| Cross-view agreement after every successful join/leave | **58/58**: committed rows = `get_game` (count, roster, spots, status) = discovery card = each tracked student's My Games card |

**Defect fixed: `update_game` checked the start time with `now()`.**

- An edit that began before kickoff and waited for the game lock committed after the start. It moved a started game days into the future.
- Fixed in `app/supabase/migrations/20261108000100_update_game_start_check.sql` (`clock_timestamp()` after the lock, for both the current and the new start).
- New test in `tests/db/game-management.test.ts`, "start-time race (D05)". The game starts in 2 s and its lock is held while the organizer's edit waits; the lock is released after kickoff.
  - **Old check** (applied temporarily): the edit returned `ok: true`.
  - **Fix:** `STARTED`, the row unchanged, and the game shows as started.

## Security review (NFR-06, phase 12 step 7, implemented scope)

| Area | What was checked | Result |
|---|---|---|
| Cache isolation | `e2e/security.spec.ts`: signed-in HTML and RSC responses for `/games`, `/games/[id]`, `/games/[id]/edit`, `/games/new`, `/my-games`, `/my-games?view=hosting`, `/profile` | All `200` with `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`; never `public`/`s-maxage` |
| Cache isolation (no server-side leak) | Right after the host's requests, another student and a visitor request the same URLs | No title, name or edit form of the host's comes back; visitors get public game facts only, and a `307` to sign-in for My Games. No `"use cache"` anywhere in `src/`. |
| Cache isolation (unauthenticated) | `curl` headers | `/` is a static redirect to `/games` for everyone (`s-maxage`, not personalized). Protected routes answer `307` without a cache header (not heuristically cacheable). Public pages are `private, no-store`. Avatars are `private, max-age=3600`, `Vary: Cookie`. |
| Direct API bypass | Existing database suites (`games-security`, `participation`, `my-games`, `profiles`, `storage`, `integrity`) re-run, 237/237 | Visitors can't call write RPCs or read memberships, profiles, messages or reports. Students can't write tables directly, edit others' games/profiles, name another user in RPCs, or reach removed games. Forged JWTs are rejected. Administrators gain no edit rights. |
| Role and upload controls | Same suites plus `e2e/auth.spec.ts` (roles), `e2e/profile.spec.ts` | `/admin/reports` is administrators only. Avatars are re-encoded server side, only the owner's folder is writable, objects are immutable, and visitors can't read them. |
| Unsafe rendering | `grep` for `dangerouslySetInnerHTML`/`innerHTML` in `src/` (non-test) | none; user text is rendered by React (escaped). The avatar route sends `nosniff` and a sandboxing CSP. |
| Auth expiry | `e2e/security.spec.ts`: four pages open in separate browser contexts, then the student's sessions are deleted on the server | Join, create, edit and profile save were each refused (the "session ended" message, or the tab sent to sign-in). The database shows no membership, no game, no edit and the original display name. Protected pages then redirect to sign-in. Existing tests cover tampered and revoked cookies (`e2e/auth.spec.ts`). |
| Secret handling | Every JavaScript file loaded across 10 pages (visitor and signed in) fetched and searched; `.next/static` and repository files searched; source ZIP searched (see the Stage 9 handoff) | 0 matches for the secret-key value, `SUPABASE_SECRET_KEY`, `sb_secret_…` or `LOCAL_SEED_PASSWORD` in browser code. `.env.local` is not tracked and not packaged. |
| Service cost | Hosted services | None used; local stack only ($0). |

No further defects were found by these checks. Removing a game (moderation) has no user interface yet; when FR-12 is built, its action must revalidate pages like the other mutations do (noted since Stage 8).

## Other fixes made in this stage

- **Game details on phones and tablets:** the availability card with Join/Leave now comes right after the game's key facts, before the description and player list. At 375 px, Join was at y = 1347 below "About this game"; now it is above it, the first block after the facts. The facts use two columns on phones.
  - Desktop (≥ 1024 px) is unchanged: the facts and description still form one card on the left, with the availability column on the right (checked in the test and by eye in the 1440 px screenshots).
- **Sidebar account name:** a long display name is truncated with an ellipsis inside the sidebar, and the full name is in a `title` tooltip. The cause was the grid's auto column growing to the name's width; it is now `grid-cols-1` (`minmax(0, 1fr)`).

## Artifacts

- **Screenshots:** `deliverables/assignment-2/screenshots/` (56 PNGs: 28 screens at desktop 1440 px and phone 375 px, with an index `README.md`). Each image has a caption bar:
  - **LOCAL DEMO DATA:** seeded sample data;
  - **REAL OPERATION:** done through the app in that run;
  - **PENDING FEATURE:** placeholder.
  - Regenerate with `app/scripts/capture-screenshots.mjs`.
- **Source package:** `deliverables/assignment-2/` (ZIPs and guide); contents and checks are in `phase-handoffs/stage-09.md`.
- **Browser test reports:** `app/playwright-report/` (local, not committed).

## Residual defects and limitations

- Pending features and criteria as listed above (FR-10, FR-12, NFR-02/03/04/09/11; message steps of NFR-01/05/06/08/10).
- Only Chromium was automated. Mobile layouts were checked in emulated viewports, not on physical phones.
- No manual screen-reader pass.
- The sign-in flow without JavaScript is designed (Continue link) but not tested.
- Carried over: no game cancellation (A05); no notification when a joined game is edited; fast successive filter changes push several history entries; search is accent-sensitive; 8 moderate npm audit advisories in development tooling.
