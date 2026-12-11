# Bronco Pickup — acceptance report

- **Production (Stage 14b, 2026-12-10):** [Stage 14b results](#stage-14b-results-production-2026-12-10): the production address, NFR-03 availability and NFR-11 cost. Branch `docs/stage-14b-production` (from `main` at `5b4257f`). Phase prompt: `implementation-prompts/13-deployment-and-handoff.md`, the parts Stage 14a didn't do.
- **Final project (Stage 13, 2026-12-05 to 2026-12-10):** this first part. Branch `feat/stage-13-acceptance` (Garrison's branch from `main` at `048f506`, finished by Cristian). Phase prompt: `implementation-prompts/12-quality-and-acceptance.md`, the parts Stage 9 left pending.
- **Assignment 2 initial release (Stage 9, 2026-11-08):** the second part, [Stage 9 results](#stage-9-results-assignment-2-initial-release-2026-11-08), unchanged. Stage 13 re-ran its checks on the current code; the figures in that part are from 2026-11-08.

Every Stage 13 result below was **measured** between 2026-12-04 and 2026-12-10: on the local stack (production build, local Supabase in Docker), and on the hosted staging app for NFR-02 (load) and the Safari runs. Nothing was estimated, simulated or copied from another build. Scope changes are dated decision-log entries (A15–A17). What's left for the final release is listed under [What's left](#whats-left-for-the-final-release).

## Release recommendation (final project)

- **Stage 13's criteria are settled.** Every local check passes, including the message and moderation steps that were pending after Stage 9.
  - NFR-02 passes on staging under decision-log A17, with every page load over 3 s still reported.
  - NFR-09 passes under A15 (Chrome, Edge, Safari; Firefox not tested).
  - NFR-04 is out of scope (A16).
- **Stage 14b (2026-12-10):** production runs at `https://broncopickup.me` (decision-log A18: it is the staging environment under its production address). NFR-03: passes for one 30-minute test session (31 of 31 checks; the workflow passed 35 minutes before it). There is no live demo: the professor replaced the live presentations with a recorded one (about 2026-12-03, because of a rain hazard). NFR-11 passes: every hosted service shows $0 and usage far inside the free plans.
- **Final re-run:** polish was skipped (2026-12-10) and no application code changed after Stage 13, so the final re-run is CI's full run on `main` at `890d9a2`: both CI jobs passed on 2026-12-10: `app` (lint, typecheck, unit tests, build) and `integration` (database and browser tests), run 48711970201.
- The CI failure on Garrison's branch was a test bug, fixed (see [Fixes](#fixes-made-in-stage-13)).

## Environment (Stage 13)

| | |
|---|---|
| Machine | Windows 11 Home 25H2 (10.0.26200), one developer PC |
| Runtime | Node.js 24.18.0, npm 11.19.0 |
| App | Next.js 16.4.5 production build (`next build` + `next start`), React 19.3.0, TypeScript 5.9.3 |
| Data | Local Supabase stack via Supabase CLI 3.0.0 in Docker 29.9.3 (PostgreSQL 17, Auth, Storage, Mailpit), all 14 migrations from a fresh `npm run db:reset` |
| Browser automation | Playwright 1.65.0 with its bundled Chromium (build 1254); axe-core 4.14.0 via `@axe-core/playwright`. Real browsers for NFR-09: installed Google Chrome 158.0.8127.108 and Microsoft Edge 158.0.4370.61 (Playwright `chrome`/`msedge` channels, headless) |
| Unit tests | Vitest 5.1.0 (jsdom), V8 coverage |
| Data sets | Local: isolated throwaway accounts (`bp-e2e-*`, `bp-test-*`) and games created per test and removed by the global teardown. Staging (NFR-02 only): 26 `bp-loadtest-NN@cpp.edu` accounts and 10 "LOAD TEST" games, removed afterwards with `cleanup.sql`. |

## Criteria (final project)

| Criterion | Result | Evidence (Stage 13 unless noted) |
|---|---|---|
| FR-01–FR-09, FR-11 | **Pass** | Full suites re-run on the current code: 464 unit, 248 database, 155 browser tests |
| FR-10 Messaging | **Pass** | `e2e/messaging.spec.ts` (incl. Garrison's new HTML-looking-text test), `tests/db/game-rpcs.test.ts` (incl. the new escaping test), the new room component test, and the message steps of `e2e/acceptance.spec.ts` and `e2e/release.spec.ts` |
| FR-12 Reporting and moderation | **Pass** | `e2e/moderation.spec.ts` (Garrison's new game-report → dismiss test and four-width checks), `tests/db/moderation.test.ts`, the report → removal step of every NFR-08 run |
| NFR-01 Responsive | **Pass (local, Chromium)** | `e2e/release.spec.ts`: create → discover → join → **message** → My Games → leave at 375/768/1024/1440, now 15 screens per width (4 game-room screens added), 0 layout problems; report dialog, admin queue and review dialog at all four widths (`e2e/moderation.spec.ts`) |
| NFR-02 Performance (page loads judged at 95%, decision-log A17) | **Pass per A17 (runs 2 and 3)** | Staging, 25 simultaneous users × 8 rounds, 1,800 checked requests per run, 0 errors. With functions in `pdx1` (runs 2 and 3), every request group is within the 95% / 2 s gate (run 3: join/leave 95.5%, details 96.0%). Page loads on throttled broadband: 29/30 and 29/30 within 3 s; the first Discover load at the burst start took 7.8 s and 9.4 s. Run 1 (`iad1`) failed both parts. See [NFR-02](#nfr-02-load-test-on-staging-25-simultaneous-users). |
| NFR-03 Availability | **Pass (Stage 14b test session, 2026-12-10)**; no live demonstration in the final project | Stage 14b, production: see [NFR-03](#nfr-03-availability-production). |
| NFR-04 Usability | **Out of scope (decision-log A16)** | No usability study in the final project; NFR-04 isn't claimed as met. No usability results were collected or invented. |
| NFR-05 Accessibility | **Pass for the automated and keyboard checks (local, Chromium)** | 0 serious/critical axe findings on all 60 workflow screen checks (15 × 4 widths) plus the room, report dialog, admin queue and review dialog at four widths; keyboard-only run now sends a message and files a report, with a visible focus indicator on every focused control. Manual screen-reader pass: not done. |
| NFR-06 Security | **Pass** | Database bypass matrix incl. messaging and moderation (`tests/db/`), cache-isolation test extended to the game room and `/admin/reports`, auth-expiry and secret checks re-run (see [Security](#security-re-check-nfr-06-messaging-and-moderation)) |
| NFR-07 Concurrency | **Pass** | `npm run test:db`: 20-way final-slot races and **58/58** cross-view agreement checks, re-run on the current code |
| NFR-08 Reliability (20 runs, 3 accounts) | **Pass** | **20/20 consecutive runs** of the three-account workflow with messages, account switches and report → removal, committed rows checked at every step (details below) |
| NFR-09 Browsers (decision-log A15: Chrome, Edge, Safari; Firefox not tested) | **Pass (per A15)** | Real Chrome 158.0.8127.108 and Edge 158.0.4370.61 on Windows 11: the four-width workflow with messages, the keyboard-only runs and the three-account workflow, **18/18** (local production build). Safari 27.2 on macOS 27.2.1 and Safari on iOS 27.2.1: the whole two-device workflow passed on staging, manually (2026-12-10; see [Safari](#nfr-09-safari-on-macos-and-iphone-manual-staging)). **Firefox: not tested** (A15). Chrome and Edge ran against the local production build, the same code as staging. |
| NFR-10 Maintainability | **Pass** | Lint 0 warnings, typecheck clean, build OK, all suites pass; every critical module ≥ 80% statements, messaging **86.7% unit / 96.7% combined** (table below) |
| NFR-11 Cost | **Pass (Stage 14b, 2026-12-10)** | Supabase Free (spend cap on, invoices $0.00), Vercel Hobby, Resend free ($0/mo), domain free through the Student Pack with auto-renew off; usage far inside the free plans; no paid AI runtime dependency. See [NFR-11](#nfr-11-cost-and-billing-production). |

## Commands and results (Stage 13)

All in `app/` with Docker Desktop running, after `npm run db:reset`.

| Command | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **464/464 unit tests** (48 files), production build |
| `npm run db:reset` + `npx supabase gen types typescript --local --schema public \| diff - src/data/database.types.ts` | all 14 migrations apply; no difference |
| `npm run test:db -- --silent=false` | **248/248** (17 files); `[participation] cross-view agreement checks passed: 58` |
| `npx playwright test` | **155/155** (1.4 min), on the final code |
| `npx playwright test e2e/acceptance.spec.ts --repeat-each=20 --workers=1 --retries=0` | **20/20** passed, 8.9 min (00:10–00:19 Pacific, 2026-12-05), 24.6–26.5 s per run |
| `E2E_REAL_BROWSERS=1 npx playwright test e2e/release.spec.ts e2e/acceptance.spec.ts --project=chrome --project=msedge` | **18/18** in Chrome 158.0.8127.108 and Edge 158.0.4370.61 (9 tests each), 1.3 min |
| `npx vitest run --coverage` and `npx vitest run --config vitest.db.config.mts --coverage` (JSON reporters, merged per file) | table below |
| Secret-key value, `SUPABASE_SECRET_KEY`, `sb_secret_…`, `LOCAL_SEED_PASSWORD` in `.next/static` | 0 / 0 / 0 / 0 files |
| `dangerouslySetInnerHTML` / `.innerHTML` in `src/` (non-test) | 0 files |
| `node scripts/load-test/make-accounts-sql.mjs`, then the SQL in the staging SQL editor | 26 accounts, 26 profiles, 26 confirmed (also tried twice locally: re-running skips existing accounts) |
| `node scripts/load-test/run.mjs` against `http://localhost:3200` (2 rounds, dry run), then `cleanup.sql` locally | all groups 100% within 2 s, 0 errors; clean-up left 0 accounts, games, messages |
| `node scripts/load-test/run.mjs` against staging, run 1 (`iad1`) / run 2 (`pdx1`) | 0 errors in 1,800 requests each; run 1 fails requests and page loads; run 2 passes every request group, fails 1 of 30 page loads (details below) |

## NFR-02: load test on staging (25 simultaneous users)

**Result: passes under decision-log A17 (runs 2 and 3); run 1 failed.**

- **Request timings pass** with the staging functions next to the database (runs 2 and 3).
- **Page loads: 29 of 30 (96.7%) within 3 s in runs 2 and 3**, which meets A17's 95%. The one load over 3 s in every run is the first browser request at the moment all users start. It waited about 7.3 s for the first byte, all three times.
- Under the original wording (every page load within 3 s) NFR-02 would not be met. A17 was decided after these runs, and says so.

**Setup:**

- **Target:** `https://bronco-pickup-staging.vercel.app` (Vercel Hobby) with hosted Supabase `bronco-pickup-staging` (Free plan, `us-west-2`). The test ran from the PC above, over its own internet connection.
- **Script:** `app/scripts/load-test/run.mjs`, which replaces Garrison's draft. Steps in `docs/deployment-runbook.md` → "Load test".
- **Accounts:** 26 confirmed `bp-loadtest-NN@cpp.edu` accounts, created beforehand in the SQL editor (`create-accounts.template.sql`, a bcrypt hash only, no email). 25 are the simulated users; the 26th is the page-load browser's account. Removed after each run with `cleanup.sql`. The secret key was never used.
- **Dataset:** the staging data plus 10 "LOAD TEST" games (10 sports, 4 locations, 3–6 days ahead, capacity 30), each with one message.
- **Workload:** all 25 users start at once. Each runs 8 rounds on another organizer's game, as the app's own HTTP requests with the student's session cookie: game list (`GET /games`) → details (`GET /games/[id]`) → join (the `joinGameAction` Server Action, as the browser sends it) → game room (`GET /games/[id]/room`) → send a message → 2 polls 1 s apart → My Games (`GET /my-games`) → leave. Think time is 250–1000 ms between steps.
- **Checks:** every response is checked: HTTP 200, the expected content (game title, message box, the user's game in My Games) and `"ok":true` with the right outcome for actions. 1,800 requests per run; **0 errors in all three runs**.
- **Page loads:** measured in Chromium at the same time as the load: empty cache, 1440 × 900, throttled to **25 Mbit/s down, 3 Mbit/s up, 40 ms minimum latency** (Chrome DevTools network emulation), timed to the `load` event. 6 pages × 5 samples, signed in as the 26th account where needed.

**Runs** (Pacific time):

1. **Run 1, 2026-12-05 00:42, functions in `iad1` (Washington, D.C., Vercel's default):** failed requests and page loads.
   - One database call from staging cost about 130 ms (`/api/health` median 155 ms against 293 ms for `/api/health/ready`, which makes one database call), and each page makes several in a row.
   - Slow requests came in bursts; between bursts every request finished under 2 s.
2. **Cristian then moved the staging functions to `pdx1`** (Portland, next to `us-west-2`) and redeployed. This was a Vercel setting; no code changed (now in the runbook).
3. **Run 2, 2026-12-05 00:55, `pdx1`:** every request group 100% within 2 s. Page loads 29/30 within 3 s.
4. **Run 3, 2026-12-10 17:43, `pdx1`, a repeat to check run 2:** every request group passes, but closer to the limit (join/leave 95.5%, details 96.0%). A stall in the first 15 seconds held some joins and page requests for 6–8 s. Page loads 29/30 within 3 s.

**The failing page load:** in all three runs it was the first Discover load as a visitor, made the instant the 25 users started. It waited 7,344 / 7,347 / 7,314 ms for the first byte.

- On an idle site the same load takes 230–320 ms, with or without throttling.
- The slow requests also cluster at the start of each run.
- **Likely cause:** Vercel starting new server instances for a sudden burst (cold starts). That isn't proven: the response headers don't show instance starts, and Vercel's logs weren't checked.

| Criterion group (≤ 2 s, errors count as over; gate ≥ 95%) | Run 1 (`iad1`) | Run 2 (`pdx1`) | Run 3 (`pdx1`) |
|---|---|---|---|
| Game list (200 requests) | 90.0% **fail** | 100.0% | 100.0% |
| Game details (200 requests) | 96.5% | 100.0% | 96.0% |
| My Games (200 requests) | 98.5% | 100.0% | 99.5% |
| Join/leave (400 requests) | 91.8% **fail** | 100.0% | 95.5% |
| Messages (room page, send, poll) (800 requests) | 98.1% | 100.0% | 99.2% |

| Page (5 loads per run; median / max ms) | Run 1 (`iad1`) | Run 2 (`pdx1`) | Run 3 (`pdx1`) |
|---|---|---|---|
| Discover (visitor) | 529 / 8313 **fail** | 380 / 7791 **fail** | 312 / 9415 **fail** |
| Sign in (visitor) | 570 / 730 | 425 / 432 | 456 / 597 |
| Discover (signed in) | 812 / 7141 **fail** | 290 / 513 | 440 / 855 |
| Game details | 1140 / 2345 | 687 / 870 | 665 / 1036 |
| Game room | 1338 / 2213 | 667 / 1167 | 841 / 926 |
| My Games | 728 / 1031 | 502 / 761 | 445 / 619 |

Run 3, per endpoint:

| Endpoint | Requests | Errors | p50 ms | p95 ms | p99 ms | max ms | ≤ 2 s |
|---|---|---|---|---|---|---|---|
| game-list | 200 | 0 | 350 | 1765 | 1793 | 1803 | 100.0% |
| game-details | 200 | 0 | 321 | 1291 | 6810 | 8145 | 96.0% |
| my-games | 200 | 0 | 305 | 690 | 1548 | 2733 | 99.5% |
| join | 200 | 0 | 460 | 6068 | 7635 | 7906 | 91.0% |
| leave | 200 | 0 | 404 | 736 | 1156 | 1414 | 100.0% |
| game-room | 200 | 0 | 397 | 1158 | 2205 | 7331 | 98.5% |
| message-send | 200 | 0 | 256 | 496 | 737 | 1141 | 100.0% |
| message-poll | 400 | 0 | 251 | 506 | 1128 | 3540 | 99.2% |

**Limitations:**

- The test ran from one PC over its own internet connection. Vercel Hobby and Supabase Free are shared infrastructure, so results vary between runs; every run is reported.
- The requests are the app's real HTTP requests, but the client is a script, so browser rendering time isn't included (the page-load part covers it).
- 25 users all starting in the same second is harsher than classroom use. The failing page load and the stalls happen at exactly that moment.
- The raw results (`results.json`, every sample) stayed on the PC; these tables are copied from them.

## NFR-09: Safari on macOS and iPhone (manual, staging)

Run by Cristian on 2026-12-10 against `https://bronco-pickup-staging.vercel.app` (functions in `pdx1`), following a written checklist and reported back.

| | MacBook | iPhone |
|---|---|---|
| System | macOS 27.2.1 | iOS 27.2.1 |
| Browser | Safari 27.2 | Safari (iOS 27.2.1) |
| Account | student A (Cristian, a staging administrator) | student B (`bp-loadtest-01@cpp.edu`, created by SQL, removed afterwards with `cleanup.sql`) |

The versions are as reported by Cristian. The checklist asked for both devices to be updated first (the criterion is the latest stable release); that wasn't separately confirmed. Steps, with the Mac as one student and the iPhone as the other:

| Step | MacBook | iPhone |
|---|---|---|
| 1. Sign in | Pass | Pass |
| 2. Create a game with every field, using Safari's date and time pickers | Pass | — |
| 3. Find it on Discover by search, open it, join; the details page turned sideways | — | Pass |
| 4. Game room: a message each way, shown on the other device without reloading; the iPhone keyboard doesn't cover the message box | Pass | Pass |
| 5. My Games (Hosting / Joined) | Pass | Pass |
| 6. Report a message | — | Pass |
| 7. Review the report on `/admin/reports` and dismiss it | Pass | — |
| 8. Leave; the room then says "Participants only" | — | Pass |
| 9. Narrowest window: phone layout, nothing cut off | Pass | — |
| 10. Keyboard only (optional) | Not run | — |
| 11. Sign out | Pass | Pass |

**Result:** the whole workflow passed on both, with no visual or functional problems reported.

**Limitations:**

- This is a manual check by one person, reported in writing; no screenshots (no problems were reported).
- The keyboard-only check wasn't run in Safari (the keyboard runs were in Chromium, Chrome and Edge).
- No automated accessibility checks ran in Safari.

## NFR-08: three-account workflow, 20 consecutive runs

`e2e/acceptance.spec.ts`, production build, Playwright Chromium, one worker, no retries. Each run uses three fresh student accounts (organizer, player A, player B), plus an administrator account for the moderation step and a fourth student for the account switch. Each run:

1. The organizer creates a game through the form. The database has exactly one game with that title and organizer.
2. Players A and B each find it by search on Discover, open it and join. The database has 3 participations.
3. The organizer opens the game room and posts. A and B open the room and see the message. A replies, and the organizer's open room shows the reply by polling, without a reload. The database has exactly those 2 messages, in order, with the right authors.
4. A and B each see the game in My Games.
5. **Account switch** in one browser: sign in as A (game listed), sign out, sign in as a student with no games (game not listed), sign out, sign in as B (game listed).
6. **Report and removal:** B reports A's reply from the room; an administrator opens `/admin/reports`, reviews it (the message text is shown) and removes it. The reply disappears from the organizer's and B's open rooms without a reload; the organizer's message stays. The database shows the report as `removed` and the message with `removed_at` set.
7. A and B leave through the confirmation dialog. The database has 1 participation (the organizer).

Result: **20/20 passed in a row** (8.9 min, 24.6–26.5 s per run). No unhandled error, no retry. The same test also passed in real Chrome and Edge, and in the full suite on the final code.

## Coverage of the critical modules (NFR-10)

Statement coverage, measured 2026-12-05 with the same method and module boundaries as Stage 9 (the script reproduces Stage 9's 81.4% / 88.2% for authentication):

- **Unit:** Vitest unit/component suite (464 tests).
- **Combined:** the unit suite plus the database integration suite (real local stack), merged per file.

Pages under `src/app/` are excluded from coverage (configured since Stage 1) and are exercised by the Playwright suite, which doesn't report coverage.

| Module (files) | Unit | Combined | Gate ≥ 80% |
|---|---|---|---|
| Authentication (21) | 81.4% | 88.2% (417/473) | Pass |
| Game creation and editing (9) | 86.3% | 95.2% (376/395) | Pass |
| Filtering and discovery (7) | 81.2% | 85.3% (186/218) | Pass |
| Participation (3) | 98.6% | 98.6% (71/72) | Pass |
| My Games (5) | 100% | 100% (61/61) | Pass |
| **Messaging:** `application/messages`, `data/message-repository`, `features/messages/*` (4) | **86.7%** | **96.7% (116/120)** | **Pass** |
| Reporting and moderation (not an NFR-10 critical module): `application/moderation`, `data/moderation-repository`, `features/moderation/*` (5) | 68.4% | 90.8% (89/98) | (reported for information) |

- **Messaging was at 26.7% (unit) before this stage.** `message-room.tsx`, the room's whole client logic (74 statements), had no unit test. The new `src/features/messages/message-room.test.tsx` (7 tests) checks:
  - messages render as plain text, in order (an HTML-looking message stays text);
  - an empty message is refused without a server call;
  - a failed or thrown send keeps the text and **reuses the same request id** on retry, and the next message gets a new one;
  - polling every 4 seconds adds new messages, **drops removed ones**, keeps older loaded history, and stops after unmount;
  - older pages load in order and a failed load is reported;
  - each message can be reported from the room.
- Garrison's new unit tests (`application/messages.test.ts`, `application/moderation.test.ts`, `features/messages/actions.test.ts`, `features/moderation/actions.test.ts`) cover the validation and the Server Actions.
- `src/features/moderation/moderation-components.test.tsx` (3 tests) covers the report dialog's error path and the admin queue (evidence shown, conflict error kept on screen, dismiss and remove).
- Changes since Stage 9 in the other modules: Stage 10 removed atmosphere, so game creation and discovery have fewer statements; their percentages moved by under 1 point.

## Security re-check (NFR-06, messaging and moderation)

| Area | What was checked | Result |
|---|---|---|
| Database authorization | `npm run test:db` (messaging, moderation, games-security, participation, my-games, profiles, storage, integrity) | All pass: visitors can't message or report; nonparticipants and players who left can't read or post; only administrators list and resolve reports; `messages` and `reports` stay default-deny to every API role |
| Cache isolation | `e2e/security.spec.ts`, extended: the game room and `/admin/reports` added to the personalized pages; the host posts a message first | Both answer `private`/`no-store` (HTML and RSC). Right after the host's requests, another student gets "Participants only" and no message text; a visitor gets `307` to sign-in and no message text |
| Unsafe rendering | `grep` for `dangerouslySetInnerHTML`/`innerHTML`; new tests with `<img src=x onerror=…>` as a message (database round trip, browser, component) | none in `src/`; the text is stored as-is and shown as text; no `img[onerror]` in the page |
| Auth expiry | `e2e/security.spec.ts` re-run | unchanged from Stage 9: writes refused after the session ends |
| Secret handling | `.next/static` searched for the secret-key value, its variable name, `sb_secret_` and `LOCAL_SEED_PASSWORD` | 0 matches |

## Fixes made in Stage 13

- **CI failure on Garrison's branch (test bug, not an app bug).** In `e2e/acceptance.spec.ts`, a fourth tab opened My Games *before* the game was created and was never reloaded, so the card could never appear; CI failed it twice (run `46360286489`). The test now opens the tab after the game exists. Garrison's earlier run (`46311619885`) failed a typecheck in `features/moderation/actions.test.ts`, which his second commit had already fixed.
- **Message assertions could pass early.** `getByText(body)` also matched the message box while it still held the typed text, so a test could go on before the message was saved. The new and extended tests check the saved message's list item and an emptied box instead.
- **Staging function region (configuration, not code):** Vercel's default `iad1` put every database call across the country (about 130 ms each), which failed the first load test. Cristian moved the functions to `pdx1` and redeployed; the runbook now has this setting, and production (Stage 14b) needs it too.
- No application code changed in this stage.

## What's left for the final release

- **NFR-01/NFR-05 on real devices.** One physical phone, an iPhone with Safari, passed the workflow (portrait and the details page sideways). Otherwise only emulated viewports were checked. No manual screen-reader pass.
- **NFR-03, NFR-11:** done in Stage 14b (below).
- ~~Final full re-run of the checks after polish.~~ Polish skipped; CI on `main` at `890d9a2`: both CI jobs passed on 2026-12-10: `app` (lint, typecheck, unit tests, build) and `integration` (database and browser tests), run 48711970201.

## Stage 14b results (production, 2026-12-10)

Measured on 2026-12-10 (Pacific time; UTC in brackets where a script logged it). Production is the Stage 14a environment under its own address (decision-log A18): Vercel project `bronco-pickup-staging` (Hobby, Function Region `pdx1`) and Supabase project `bronco-pickup-staging` (`us-west-2`, Free), now at `https://broncopickup.me`. Steps: `docs/deployment-runbook.md` → "Production address".

### Production address, checked from outside

Run from a Windows 11 PC with `curl` and `nslookup`, about 18:30 (02:30 UTC on 2026-12-11), through Cloudflare's DNS (the campus DNS server still had the old answer cached, see below).

| Check | Result |
|---|---|
| `nslookup broncopickup.me 1.1.1.1` and `8.8.8.8` | `216.198.79.1` (Vercel); `www` resolves to the same |
| Certificate | Let's Encrypt, `CN=broncopickup.me`, valid until 2027-03-11 |
| `https://www.broncopickup.me/` | `307` → `https://broncopickup.me/` |
| `http://broncopickup.me/` | `308` → `https://broncopickup.me/` |
| `GET /api/health/ready` | 200, `"status":"ready"`, database `ok`; `x-vercel-id: sfo1::pdx1::…` (functions in Portland, next to the database) |
| `/` · `/games`, `/register` · `/my-games` signed out | `307` → `/games` · 200 · `307` → `/sign-in?next=%2Fmy-games` |
| The 9 scripts loaded by `/register` | no `sb_secret_`, `service_role` or `SUPABASE_SECRET_KEY` |
| `https://bronco-pickup-staging.vercel.app/api/health/ready` | still 200 `ready` (same deployment and database) |

**DNS caching on campus:** for about an hour after the switch, the Cal Poly DNS server (`134.71.71.71`) still answered "no address" for `broncopickup.me` (cached from the minutes when the old records were deleted), so the site didn't open on campus Wi-Fi while it already worked elsewhere (Cristian's MacBook). Check the site on campus Wi-Fi before a demo there.

### Primary workflow on production (Cristian, manual)

MacBook, Safari, 18:38–18:45. Student A was Cristian's own account (an administrator); students B and C were `bp-loadtest-01@cpp.edu` and `bp-loadtest-02@cpp.edu`, created by SQL in the SQL editor (`app/scripts/load-test/make-accounts-sql.mjs … 2`; no email sent) and removed after the session with `cleanup.sql` (0 / 0 / 0, run by Cristian). As reported by Cristian:

| Step | Result |
|---|---|
| Register with `someone@example.com` | refused: "Use your @cpp.edu email address. Other domains, including subdomains, are not accepted." |
| A creates a tennis game; B and C find it on Discover and join | pass |
| Messages in the game room, seen by the others without reloading | pass |
| The game in My Games for A, B and C | pass |
| B reports A's message; A dismisses it under Admin → Reports | pass |
| C leaves; C's room link says "Participants only" | pass |
| "Forgot password" for A | the reset email arrived from `no-reply@broncopickup.me` and the reset worked (which folder it landed in wasn't recorded) |

### NFR-03: availability (production)

NFR-03 criterion: during each scheduled 30-minute demonstration or test session, a once-a-minute automated check succeeds 100% of the time, and the complete primary workflow passes immediately before.

**Test session 1, 2026-12-10, 19:20:36–19:50:36 Pacific (03:20:36–03:50:36 UTC on 2026-12-11):** `app/scripts/uptime/check.mjs` on Cristian's Windows 11 PC (Node v24.18.0) against `https://broncopickup.me/api/health/ready`, which also asks the database to answer.

| | |
|---|---|
| Checks | **31 of 31 succeeded (100%)**: one at the session start (19:20:36), one each minute, one at the end (19:50:36); every one HTTP 200, `"status":"ready"` |
| Answer times | 185–558 ms (median 244 ms); all 31 answered by functions in `pdx1` |
| Workflow before the session | the three-account workflow above, 18:38–18:45 Pacific: **passed** |
| Result | **Pass for this test session** |

- **Gap:** the workflow finished about 35 minutes before the session started, not immediately before: the session was meant to start right after, but the PC's campus DNS server didn't find the new address until 19:20 (the script started on its own when it did). Nothing was deployed or changed in between.
- The script printed and saved every check as it ran (`uptime-<start>.jsonl` and `summary-<start>.md`, kept outside the repository). Per-check times (ms), in order: 292, 447, 285, 219, 244, 333, 242, 264, 204, 261, 249, 558, 238, 259, 217, 271, 224, 218, 225, 231, 244, 248, 199, 215, 519, 185, 222, 416, 203, 297, 273.
- **No live demonstration:** the professor replaced the live presentations with a recorded one (about 2026-12-03, because of a rain hazard), so the final project has no live demonstration. This test session is the NFR-03 record for the final project. If a live session is scheduled after all, it gets its own workflow run and logged 30 minutes (runbook → "Before and during a demo").

### NFR-11: cost and billing (production)

Dashboards viewed by Cristian on 2026-12-10, about 19:00; figures copied from his screenshots.

| Service | Plan and charges | Usage (period) |
|---|---|---|
| Supabase (organization) | **Free Plan**; spend cap enabled ("You won't be charged any extra for usage"); past invoices shown: 2026-09-19 **$0.00**, 2026-08-19 **$0.00** (both paid) | Project `bronco-pickup-staging`, billing cycle 2026-11-20 to 2026-12-20: database 0.028 GB, egress 0.039 GB, cached egress 0.001 GB, storage 0 GB, 56 monthly active users, 0 Realtime messages and connections, 0 Edge Function invocations, log ingestion 0.031 GB. The database is 5.6% of the 500 MB Free-plan database limit and storage 0% of 1 GB (limits from the runbook, checked 2026-11-28); the other figures are close to zero |
| Vercel | **Hobby**, team "Cristian Gramada's projects", Active (v0: Free) | Last 30 days (2026-11-10 to 2026-12-10): Fast Data Transfer 133.85 MB of 100 GB; Fast Origin Transfer 172.14 MB; CDN requests 16.6K; ISR reads 2.3K. Function invocations and duration weren't in the screenshot |
| Resend | Transactional 3,000 emails **$0/mo**; Marketing 1,000 contacts **$0/mo** | Emails sent this month: not recorded. Free-plan limit 100/day, 3,000/month |
| Namecheap (`broncopickup.me`) | Domain active 2026-11-28 to 2027-11-29; WithheldforPrivacy on until 2027-11-28; **auto-renew off** for both, so nothing renews automatically. Billing history: not found in the dashboard; **$0 stated by Cristian** (GitHub Student Developer Pack) | — |
| GitHub | **$0 stated by Cristian**; the billing page wasn't viewed | — |
| Paid AI at runtime | none: `app/package.json` has no AI SDK, and Vercel holds only the three `NEXT_PUBLIC_*` variables (runbook inventory) | — |

**Result: pass.** Every hosted service shows (or, for Namecheap and GitHub, Cristian states) $0, and measured Supabase and Vercel usage is far inside the free plans. The criterion asks for this at the end of every sprint; this is the record for the final sprint, 2026-12-10.

**Backups (phase prompt 13, step 5):** the Supabase dashboard (Database → Backups) says "Free Plan does not include project backups". Recovery is forward-only: fixing migrations (runbook step 4), and Vercel Instant Rollback for the app (not exercised in this stage).

---

## Stage 9 results (Assignment 2 initial release, 2026-11-08)

> **Historical: Assignment 2 results (2026-11-08).** Superseded by the final-project results above; kept as the record of the initial release. Statements below such as "Final project release: not ready" describe November 8, before Stages 10–14b added messaging (FR-10), moderation (FR-12) and the hosted app.

Date: 2026-11-08 · Stage 9 · Branch `feat/stage-09-quality-package` (from `main` at `6da4a16`) · Phase prompt: `implementation-prompts/12-quality-and-acceptance.md`, parts relevant to the initial release.

Every result below was **measured** in this stage on the local stack. Nothing here was estimated, simulated or copied from another build. Criteria that need a deployment, real browsers, real participants or features that don't exist yet are **Pending**, not passed.

### Release recommendation

- **Assignment 2 initial release: ready to submit**, with the pending items disclosed (see [`implemented-vs-pending.md`](implemented-vs-pending.md)). FR-01–FR-09 and FR-11 work end to end with real persistence, authorization and concurrency control. Every executable local check passes.
- **Final project release: not ready.** FR-10 messaging and FR-12 moderation are not built. NFR-02, NFR-03, NFR-04, NFR-09 and NFR-11 have no evidence yet. NFR-01, NFR-05, NFR-06, NFR-08 and NFR-10 are verified only for the implemented scope.

### Environment

| | |
|---|---|
| Machine | Windows 11 Home (10.0.26200), one developer PC |
| Runtime | Node.js 24.18.0, npm 11.19.0 |
| App | Next.js 16.4.5 production build (`next build` + `next start`), React 19.3, TypeScript 5.9.3 |
| Data | Local Supabase stack via Supabase CLI 3.0.0 in Docker 29.9.2 (PostgreSQL, Auth, Storage, Mailpit). No hosted project. |
| Browser automation | Playwright 1.65.0 with its bundled **Chromium 158.0.8127.18** only; axe-core 4.14.0 via `@axe-core/playwright` |
| Data sets | Tests create isolated throwaway accounts (`bp-e2e-*`, `bp-test-*`) and games and remove them afterwards. Screenshots use the labelled local demo seed (`npm run db:seed`: 4 accounts, 11 games). |

### Criteria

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

### Commands and results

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

### Responsive layout and accessibility (NFR-01, NFR-05)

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

### Coverage of the critical modules (NFR-10)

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

### Concurrency and agreement (NFR-07)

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

### Security review (NFR-06, phase 12 step 7, implemented scope)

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

### Other fixes made in this stage

- **Game details on phones and tablets:** the availability card with Join/Leave now comes right after the game's key facts, before the description and player list. At 375 px, Join was at y = 1347 below "About this game"; now it is above it, the first block after the facts. The facts use two columns on phones.
  - Desktop (≥ 1024 px) is unchanged: the facts and description still form one card on the left, with the availability column on the right (checked in the test and by eye in the 1440 px screenshots).
- **Sidebar account name:** a long display name is truncated with an ellipsis inside the sidebar, and the full name is in a `title` tooltip. The cause was the grid's auto column growing to the name's width; it is now `grid-cols-1` (`minmax(0, 1fr)`).

### Artifacts

- **Screenshots:** `deliverables/assignment-2/screenshots/` (56 PNGs: 28 screens at desktop 1440 px and phone 375 px, with an index `README.md`). Each image has a caption bar:
  - **LOCAL DEMO DATA:** seeded sample data;
  - **REAL OPERATION:** done through the app in that run;
  - **PENDING FEATURE:** placeholder.
  - Regenerate with `app/scripts/capture-screenshots.mjs`.
- **Source package:** `deliverables/assignment-2/` (ZIPs and guide); contents and checks are in `phase-handoffs/stage-09.md`.
- **Browser test reports:** `app/playwright-report/` (local, not committed).

### Residual defects and limitations

- Pending features and criteria as listed above (FR-10, FR-12, NFR-02/03/04/09/11; message steps of NFR-01/05/06/08/10).
- Only Chromium was automated. Mobile layouts were checked in emulated viewports, not on physical phones.
- No manual screen-reader pass.
- The sign-in flow without JavaScript is designed (Continue link) but not tested.
- Carried over: no game cancellation (A05); no notification when a joined game is edited; fast successive filter changes push several history entries; search is accent-sensitive; 8 moderate npm audit advisories in development tooling.
