# Stage 13 Handoff — Final acceptance

Date: 2026-12-05 · Owner: `Gibson74` (taken over and finished by `cristiangramada`, with Garrison's agreement) · Phase prompt: `implementation-prompts/12-quality-and-acceptance.md` (the parts Stage 9 left pending) · Branch: `feat/stage-13-acceptance` (from `main` at `048f506`) · Status: **local part and NFR-02 run complete, waiting for the owner's review; NFR-02 not met (one page load); NFR-04 and part of NFR-09 pending**

## Completed work

Scope chosen by Cristian on 2026-12-05: the **local evidence** (NFR-10 messaging coverage, NFR-08 20 three-account runs, the message steps of NFR-01/05/06, NFR-07 re-run), then the **NFR-02 load test on staging**. The usability study (NFR-04) and the rest of NFR-09 were not run; see Open issues.

- **CI fixed.** Garrison's branch failed CI on `e2e/acceptance.spec.ts`: a tab opened My Games before the game existed and was never reloaded. Test bug, not an app bug. Rewritten (below).
- **NFR-08 three-account workflow** (`e2e/acceptance.spec.ts`): create → discover/join (×2) → messages both ways with polling → My Games → account switches through sign-out (including a student with no games) → report → administrator removal (message leaves open rooms) → leave. Committed rows checked at each step. Run 20 times in a row.
- **NFR-01/NFR-05 message step** (`e2e/release.spec.ts`): the four-width workflow now includes the game room (organizer posts, player replies, the organizer's open room receives it); 4 more checked screens per width. The keyboard-only run now opens the room, sends a message and files a report.
- **NFR-06** (`e2e/security.spec.ts`): cache isolation now covers `/games/[id]/room` and `/admin/reports`, and checks that another student and a visitor never get the room's messages.
- **NFR-10**: new component tests for the room (`message-room.test.tsx`, 7) and the moderation UI (`moderation-components.test.tsx`, 3). Messaging coverage 26.7% → 86.7% unit, 96.7% combined.
- **NFR-02 load test on staging** (`app/scripts/load-test/`, replacing Garrison's draft): SQL to pre-create 26 confirmed `bp-loadtest-NN@cpp.edu` accounts (bcrypt hash only, no email), a clean-up SQL, and `run.mjs`. It runs 25 simultaneous users × 8 rounds through the app's real HTTP requests and Server Actions, checking every response, while a throttled Chromium times initial page loads. Run 1 (functions in `iad1`) failed. Cristian moved the staging functions to `pdx1` (next to the database). Run 2: every request group 100% within 2 s, but 1 of 30 page loads took 7.8 s, so NFR-02 is still a fail.
- **NFR-09 tooling**: `E2E_REAL_BROWSERS=1` adds Playwright projects for the installed Google Chrome and Microsoft Edge (`--project=chrome --project=msedge`); off by default and in CI.
- From Garrison's commits (kept): unit tests for message/report validation and their Server Actions; an HTML-looking-message test (database and browser); a game report → dismiss browser test; layout and axe checks of the room, report dialog, admin queue and review dialog at four widths; a draft load script `app/scripts/acceptance-load.mjs`, replaced by `app/scripts/load-test/run.mjs` (it called the database directly, once per user, with all 25 joining one game).

No application code, route, RPC, table or contract changed.

### Files

- New: `app/e2e/acceptance.spec.ts` (Garrison's, rewritten); `app/scripts/load-test/run.mjs`, `make-accounts-sql.mjs`, `create-accounts.template.sql`, `cleanup.sql` (replace Garrison's draft `app/scripts/acceptance-load.mjs`, removed); `app/src/application/messages.test.ts`, `app/src/application/moderation.test.ts`, `app/src/features/messages/actions.test.ts`, `app/src/features/moderation/actions.test.ts` (Garrison's); `app/src/features/messages/message-room.test.tsx`, `app/src/features/moderation/moderation-components.test.tsx`; this handoff.
- Changed: `app/e2e/release.spec.ts`, `app/e2e/security.spec.ts`, `app/playwright.config.ts`; `app/e2e/messaging.spec.ts`, `app/e2e/moderation.spec.ts`, `app/tests/db/game-rpcs.test.ts` (Garrison's additions); `docs/acceptance-report.md`, `docs/deployment-runbook.md` (function region, load-test steps), `docs/requirements-traceability.md`, `docs/progress-checklist.md`, `docs/roadmap.md`.
- Migrations: none. On staging, only test data was added and removed (NFR-02 accounts and games), and the Vercel function region was changed (below).

## Decisions and deviations

- NFR-09 keeps its original wording (Chrome, Edge, Firefox and Safari). A draft entry making Safari optional was dropped: Cristian has a MacBook and an iPhone for the Safari runs.
- The NFR-08 run adds an administrator and a fourth student to the three workflow accounts: the administrator for the moderation step (phase prompt 12, step 2), the fourth for the account switch to an account with no games.
- **Staging function region `iad1` → `pdx1`** (Vercel setting, changed by Cristian on 2026-12-05 after run 1): every database call from `iad1` crossed the country (about 130 ms each). Recorded in the runbook; production (Stage 14b) needs the same.
- **Load-test accounts are made by SQL in the hosted SQL editor**, not by email sign-up (Supabase's email limits) and not with the secret key. The SQL carries only a bcrypt hash; the password stays in untracked `app/.env.local`.
- No contract change.

## Validation

Run 2026-12-04/05 on Windows 11 Home 25H2, Node v24.18.0, Docker Desktop 29.9.3 with the local Supabase stack (Postgres 17), from a fresh `npm run db:reset` with all 14 migrations. Git worktree of `feat/stage-13-acceptance`.

| Command (in `app/`) | Result |
|---|---|
| `npm run check` (final code) | lint 0 warnings, typecheck clean, 464/464 unit tests (48 files), production build OK |
| `npm run db:reset` + `npx supabase gen types typescript --local --schema public \| diff - src/data/database.types.ts` | all 14 migrations apply; no difference |
| `npm run test:db -- --silent=false` | 248/248 (17 files); 58/58 cross-view agreement checks |
| `npx playwright test` (final code) | 155/155 |
| `npx playwright test e2e/acceptance.spec.ts --repeat-each=20 --workers=1 --retries=0` | **20/20 consecutive runs** (8.9 min) |
| `npx playwright test e2e/release.spec.ts e2e/acceptance.spec.ts` | 9/9 (four widths with the room step: 0 layout problems, 0 serious/critical axe findings; keyboard-only at 375 and 1440) |
| `npx playwright test e2e/security.spec.ts` | 3/3 (cache isolation incl. the room and `/admin/reports`) |
| `E2E_REAL_BROWSERS=1 npx playwright test e2e/release.spec.ts e2e/acceptance.spec.ts --project=chrome --project=msedge` | 18/18 in Chrome 158.0.8127.108 and Edge 158.0.4370.61 |
| Unit and database coverage (JSON, merged per file) | messaging 86.7% unit / 96.7% combined; every critical module ≥ 80% (table in `docs/acceptance-report.md`) |
| `.next/static` searched for the secret-key value, `SUPABASE_SECRET_KEY`, `sb_secret_`, `LOCAL_SEED_PASSWORD` | 0 files each |
| NFR-02: account SQL in the staging SQL editor (run by Cristian) | 26 accounts, 26 profiles, 26 confirmed |
| NFR-02: `node scripts/load-test/run.mjs` against staging, run 1 (`iad1`, 00:42 Pacific) | 1,800 requests, 0 errors; **fail**: game list 90.0%, join/leave 91.8% within 2 s; Discover loads up to 8.3 s |
| NFR-02: same, run 2 (`pdx1`, 00:55 Pacific) | 1,800 requests, 0 errors; **every request group 100% within 2 s**; page loads 29/30 within 3 s, **1 at 7.8 s** (first Discover load at the 26-user start) → NFR-02 **fail** |
| NFR-02: `cleanup.sql` in the staging SQL editor | 0 accounts, 0 games, 0 messages left (Cristian, 2026-12-05). Checked from outside: no "LOAD TEST" game on Discover, a load account can no longer sign in, `/api/health/ready` = `ready` |
| Garrison's CI runs on this branch | `46311619885` failed (typecheck in `features/moderation/actions.test.ts`, fixed in his second commit); `46360286489` failed (`e2e/acceptance.spec.ts`, the stale-tab test bug, fixed here); 248/248 database tests passed there |

**Not verified:**

- The cause of the 7.3 s first-byte page load at the 26-user start (likely a Vercel cold start; not proven).
- NFR-04 usability sessions (not run; no materials written).
- NFR-09: Firefox (not installed on this laptop); Chrome and Edge against the hosted app; Safari on macOS and iPhone (Cristian's devices; not run yet).
- Manual screen-reader pass; physical phones and tablets (emulated viewports only).
- CI on the final commit: runs on the pull request after it's opened (not yet run when this was written).

## Open issues

- **NFR-02 fails on one page load.** Requests pass; 1 of 30 page loads took 7.8 s at the instant all users started (same in both runs). Next: check Vercel's logs for a cold start in that minute and re-run, or a team decision-log entry on how page loads are judged. Details in `docs/acceptance-report.md` → NFR-02 and "What's left".
- **NFR-04:** the script and recording sheet still need writing; the three sessions need booking on staging.
- **NFR-09:** Chrome 158 and Edge 158 pass locally (real browsers, local build). Still needed: Firefox; Safari on Cristian's MacBook and iPhone; Chrome/Edge/Firefox against staging.
- Carried over from Stage 12: the Report button shows on a student's own messages; `as never` casts in the messaging and moderation adapters; no screen for resolved reports.

## How to review

From `app/` with Docker running:

1. `npm run db:reset`, then `npm run check`, `npm run test:db`, `npx playwright test`.
2. The NFR-08 run: `npx playwright test e2e/acceptance.spec.ts --repeat-each=20 --workers=1 --retries=0` (about 9 minutes).
3. Real browsers (Windows with Chrome and Edge installed): `$env:E2E_REAL_BROWSERS=1; npx playwright test e2e/release.spec.ts e2e/acceptance.spec.ts --project=chrome --project=msedge`.
4. Read `docs/acceptance-report.md` (Stage 13 part).

## Next

- Stage 14b (Cristian) can start: nothing here changes the app, the schema or staging.
- Before the final package: NFR-02 on staging, the NFR-04 sessions, NFR-09 on Firefox and on the hosted app, then the final full re-run after polish (roadmap).
