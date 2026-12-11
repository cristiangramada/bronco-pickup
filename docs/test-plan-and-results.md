# Bronco Pickup — Test Plan and Results

CS 4800.02 Software Engineering · Fall 2026 · Final-project package, 2026-12-10

This is the Test Case Specification deliverable for the final project. It builds on the team's **Test Case Specification** (in-class Exercise 8, `Bronco_Pickup_Test_Case_Specification.docx`, version 1.0, 2 November 2026: test cases TC-01 to TC-16 and the use-case traceability matrix) and records how those cases, and the non-functional criteria, were actually executed and with what result.

Contents: 1 strategy · 2 plan · 3 test suites · 4 test cases TC-01–TC-16 · 5 traceability matrix · 6 results summary · 7 what was not tested

Every result below was measured; nothing was estimated or copied from another build. The full evidence, with commands, dates, versions and every slow sample, is in [`acceptance-report.md`](acceptance-report.md).

## 1. Test strategy and approach

**Principles** (from the Exercise 8 specification and `docs/implementation-plan.md`):

- **Test against real persistence.** Permissions, capacity and concurrency are proven against a real Supabase stack (PostgreSQL, Auth, Storage) with real signed-in sessions, never mocks. The Exercise 8 specification says: "UI-only prototype behavior is insufficient evidence".
- **Test every layer that enforces a rule.** A rule the browser checks is also checked, and tested, in the database (for example, a direct sign-up with a `gmail.com` address, or a direct `join_game` on a full game).
- **Positive, negative, boundary and race cases** for each requirement: invalid input, ownership, full and started games, removed content, retries after a lost response, and 20+ simultaneous requests.
- **Isolated, throwaway data.** Each run creates its own `bp-e2e-*` / `bp-test-*` accounts and games and removes them afterwards; nothing depends on demo data.
- **Automate, then run in CI on every pull request.** A pull request can't merge unless the `app` and `integration` CI jobs pass.
- **Never report a check that didn't run.** Each stage handoff lists the exact commands and results, and what wasn't verified.

**Test levels:**

| Level | Tool | What it covers |
|---|---|---|
| Unit and component | Vitest (jsdom), V8 coverage | Domain rules, use cases with fake ports, Server Actions, client components (game form, message room, moderation dialogs) |
| Database integration | Vitest against the local Supabase stack in Docker | Row-level security, every RPC, constraints, triggers, the 20-way final-slot race, cross-view agreement, Storage policies |
| Browser end-to-end | Playwright (Chromium) on a production build, with axe-core | Every feature through the UI; the whole workflow at 375, 768, 1024 and 1440 px; keyboard-only runs; cache isolation; session expiry |
| Real browsers | Playwright with installed Chrome and Edge; manual Safari on macOS and iPhone | NFR-09 |
| Load | `app/scripts/load-test/run.mjs` against the hosted app | NFR-02: 25 simultaneous users |
| Availability | `app/scripts/uptime/check.mjs` against production | NFR-03: a check every minute for 30 minutes |
| Manual hosted runs | A written checklist, three accounts | The primary workflow on staging and production; email delivery |
| Review | Billing dashboards, secret scans of the browser bundle | NFR-11, NFR-06 secret handling |

## 2. Test plan

| Item | Plan |
|---|---|
| Scope | FR-01 to FR-12 and NFR-01 to NFR-11 from `functional-requirements.md`, as amended in `docs/decision-log.md` (A13: atmosphere removed; A15, A16, A17 for NFR-09, NFR-04, NFR-02) |
| Environments | (1) Local: Windows 11, Node.js 24, Docker Desktop with the Supabase stack, production build. (2) CI: GitHub Actions, Ubuntu, a fresh Supabase stack per run. (3) Hosted: `https://broncopickup.me` (also `bronco-pickup-staging.vercel.app`), Vercel `pdx1` + Supabase `us-west-2` |
| Test data | Throwaway accounts made by the tests; 20 contenders for the race; 26 `bp-loadtest-NN@cpp.edu` accounts made by SQL for the load test, removed afterwards with `cleanup.sql` |
| Roles | Each stage's owner wrote and ran its tests; a teammate reviewed the pull request; CI gated the merge. Final acceptance (Stage 13) was started by Garrison and finished by Cristian; the hosted manual runs were done by Cristian |
| Schedule | Tests were written with each stage (Stages 1–12, 2026-11-05 to 11-28). Final acceptance: Stage 13, 2026-12-04 to 12-10. Production checks: Stage 14b, 2026-12-10. Final CI run on `main`: 2026-12-10 |
| Entry criteria | The stage's code builds; the local stack runs every migration from scratch (`npm run db:reset`); generated types match the migrations |
| Exit criteria | `npm run check`, `npm run test:db` and `npx playwright test` all pass; each requirement's criterion measured, or a dated decision-log entry recording why not |
| Defects | Found defects are fixed in the stage that finds them and recorded in its handoff (for example, the Stage 8 hidden-page leak after sign-out, the Stage 13 stale-tab test bug) |
| Risks | Free-plan hosting varies between runs (every run reported); one tester PC for load; no Firefox (A15) |

**Commands** (from `app/`, Docker running):

```
npm run check          # lint (0 warnings), typecheck, unit tests, production build
npm run test:db        # database integration tests
npx playwright test    # browser tests (needs: npx playwright install chromium)
```

## 3. Test suites

Counts from the Stage 13 run on the final application code (2026-12-05); no application code changed afterwards. CI ran all three suites again on `main` at `890d9a2` on 2026-12-10 and both jobs passed (run 48711970201).

| Suite | Files | Tests | Result |
|---|---|---|---|
| Unit and component (`src/**/*.test.ts(x)`) | 48 | 464 | 464 passed |
| Database integration (`tests/db/`) | 17 | 248 | 248 passed (58/58 cross-view agreement checks) |
| Browser (`e2e/*.spec.ts`) | 12 specs | 155 | 155 passed |
| NFR-08 repeat of `e2e/acceptance.spec.ts` | 1 | 20 runs | 20/20 in a row |
| Real Chrome 158 and Edge 158 (`release` + `acceptance` specs) | 2 | 18 | 18 passed |

Browser specs: `auth`, `profile`, `games`, `discovery`, `participation`, `my-games`, `messaging`, `moderation`, `release` (four widths and keyboard-only), `acceptance` (three-account workflow), `security` (cache isolation, session expiry, secrets) and `shell` (layout, accessibility, health endpoints). Database test files (the 14 in `tests/db/`, plus three adapter tests in `src/data/` that need the stack): `auth-and-profiles`, `auth-flow`, `profiles`, `storage`, `game-rpcs`, `game-management`, `games-security`, `discovery`, `participation`, `concurrency`, `my-games`, `moderation`, `integrity` and `reference-data`.

## 4. Test cases TC-01 to TC-16

The 16 cases are specified in full (preconditions, steps, expected results) in the Exercise 8 document. Each was automated; the table says where, and the result of the final runs. "Pass" means every expected result in the case was checked by the named tests.

| Case | Title | Requirement | Executed by | Result |
|---|---|---|---|---|
| TC-01 | Register, sign in and sign out | FR-01 | `e2e/auth.spec.ts` (register, confirm from the test inbox, sign in, return paths, sign out); `tests/db/auth-flow.test.ts` | Pass |
| TC-02 | Reject invalid registration and credentials | FR-01, NFR-06 | `e2e/auth.spec.ts` (ineligible domains, wrong password); `tests/db/auth-and-profiles.test.ts` and `auth-flow.test.ts` (the Auth hook and trigger refuse a direct sign-up that skips the form) | Pass |
| TC-03 | Create, view and edit a student profile | FR-02, NFR-06 | `e2e/profile.spec.ts`; `tests/db/profiles.test.ts` (another student's edit refused); `tests/db/storage.test.ts` | Pass |
| TC-04 | Browse, search and filter upcoming games | FR-03, FR-04 | `e2e/discovery.spec.ts`; `tests/db/discovery.test.ts` (search, each filter, combinations, past and removed games excluded). The atmosphere filter no longer exists (A13) | Pass |
| TC-05 | Complete and consistent game details | FR-07 | `e2e/discovery.spec.ts` (details; counts agree with the card); `tests/db/discovery.test.ts` (cards agree with `get_game`) | Pass |
| TC-06 | Create and publish a valid game | FR-05 | `e2e/games.spec.ts` (every field, survives a reload and a new session); `tests/db/game-rpcs.test.ts` (organizer is the first participant) | Pass |
| TC-07 | Reject incomplete and invalid game creation | FR-05 | `e2e/games.spec.ts` (invalid input kept and explained, nothing saved); `tests/db/game-management.test.ts` and `game-rpcs.test.ts` (direct calls refused, no partial rows) | Pass |
| TC-08 | Edit an owned game; reject non-owner edits | FR-06, NFR-06 | `e2e/games.spec.ts` (organizer edits; others get no form; capacity below attendance refused); `tests/db/games-security.test.ts`, `game-management.test.ts` | Pass |
| TC-09 | Join and leave an upcoming game | FR-08, FR-09, NFR-07 | `e2e/participation.spec.ts`; `tests/db/participation.test.ts` (every view agrees after each step) | Pass |
| TC-10 | Prevent duplicate joins and joining full games | FR-08, FR-09 | `e2e/participation.spec.ts` (game filled after the page loaded; double click); `tests/db/participation.test.ts` (10 simultaneous joins by one student add one row) | Pass |
| TC-11 | Protect the final position under concurrency | FR-09, NFR-07 | `tests/db/concurrency.test.ts` (20 sessions call `join_game` at the same instant: exactly one joins); `tests/db/participation.test.ts` (25 students through the use case) | Pass |
| TC-12 | Exchange persistent game-room messages | FR-10 | `e2e/messaging.spec.ts` (two participants, polling updates, older history, retry without duplicates); `tests/db/game-rpcs.test.ts` | Pass |
| TC-13 | Restrict messages to current participants | FR-10, NFR-06 | `e2e/messaging.spec.ts` (leaving removes access at once); `tests/db/games-security.test.ts` (visitors and non-participants get no messages); `e2e/security.spec.ts` | Pass |
| TC-14 | Show only the current student's upcoming games | FR-11 | `e2e/my-games.spec.ts` (account switches never show the previous student); `tests/db/my-games.test.ts` | Pass |
| TC-15 | Report content and enforce administrator moderation | FR-12, NFR-06 | `e2e/moderation.spec.ts` (message report → removal; game report → dismiss; students refused the queue); `tests/db/moderation.test.ts` | Pass |
| TC-16 | Complete the primary three-student workflow, 20 runs | FR-03–05, FR-07–11, NFR-08 | `e2e/acceptance.spec.ts --repeat-each=20` (create, discover, join ×2, messages both ways, My Games, account switches, report → removal, leave; committed rows checked at each step) | Pass: 20/20 consecutive runs |

## 5. Traceability matrix

### Functional requirements

| Requirement | Use case | Test cases (Exercise 8) | Main automated tests | Hosted check | Status |
|---|---|---|---|---|---|
| FR-01 Registration and authentication | UC-01 | TC-01, TC-02 | `auth.spec`, `auth-flow`, `auth-and-profiles` | Register refused for `example.com`; reset email received (production) | Pass |
| FR-02 Student profiles | UC-02 | TC-03 | `profile.spec`, `profiles`, `storage` | — | Pass |
| FR-03 Game discovery | UC-03 | TC-04, TC-16 | `discovery.spec`, `discovery` | Find by search (production, Safari) | Pass |
| FR-04 Game filtering | UC-04 | TC-04, TC-16 | `discovery.spec`, `discovery` | — | Pass (without atmosphere, A13) |
| FR-05 Game creation | UC-05 | TC-06, TC-07, TC-16 | `games.spec`, `game-rpcs`, `game-management` | Create a tennis game (production) | Pass (without atmosphere, A13) |
| FR-06 Game editing | UC-06 | TC-08 | `games.spec`, `games-security`, `game-management` | — | Pass |
| FR-07 Game details | UC-07 | TC-05, TC-06, TC-09–11, TC-16 | `discovery.spec`, `participation.spec`, `discovery` | — | Pass |
| FR-08 Join and leave | UC-08 | TC-09–11, TC-16 | `participation.spec`, `participation` | Join ×2, leave (production) | Pass |
| FR-09 Capacity management | UC-09 | TC-08–11, TC-16 | `concurrency`, `participation`, `integrity` | — | Pass |
| FR-10 Game-room messaging | UC-10 | TC-12, TC-13, TC-16 | `messaging.spec`, `game-rpcs`, `games-security`, `message-room.test.tsx` | Messages both ways without reloading (production, Safari) | Pass |
| FR-11 My Games | UC-11 | TC-06, TC-09, TC-11, TC-14, TC-16 | `my-games.spec`, `my-games` | Listed for all three accounts (production) | Pass |
| FR-12 Reporting and moderation | UC-12 | TC-15 | `moderation.spec`, `moderation`, `moderation-components.test.tsx` | Report → dismiss (production) | Pass |

### Non-functional requirements

| Requirement | How it was verified | Result |
|---|---|---|
| NFR-01 Responsive design | The whole workflow, including the game room, at 375, 768, 1024 and 1440 px with layout checks (`release.spec`); a real iPhone in Safari | Pass (emulated widths plus one real phone) |
| NFR-02 Performance | Staging load test: 25 simultaneous users × 8 rounds, 1,800 checked requests per run, three runs | Pass under A17 (runs 2 and 3): every request group ≥ 95% within 2 s; page loads 29/30 within 3 s. Run 1 (functions in `iad1`) failed |
| NFR-03 Availability | Three-account workflow, then `check.mjs` for 30 minutes on production | Pass for the test session: 31/31 checks, 185–558 ms |
| NFR-04 Usability | — | Out of scope (A16); not claimed |
| NFR-05 Accessibility | axe on every workflow screen at four widths; keyboard-only runs with a visible focus check | Pass for the automated and keyboard checks; no manual screen-reader pass |
| NFR-06 Security | Database authorization tests for every operation and role; cache isolation; session expiry; secret scan of the browser bundle | Pass |
| NFR-07 Integrity and concurrency | 20-way and 25-way final-slot races; 58 cross-view agreement checks | Pass: exactly one joins; 58/58 agree |
| NFR-08 Reliability | TC-16 repeated 20 times in a row | Pass: 20/20 |
| NFR-09 Browsers | Real Chrome 158 and Edge 158 (automated); Safari 27.2 on macOS and iOS 27.2.1 (manual, staging) | Pass under A15; Firefox not tested |
| NFR-10 Maintainability | Lint, typecheck, build, all suites; statement coverage per critical module | Pass: every critical module ≥ 80% (messaging 86.7% unit, 96.7% with the database tests) |
| NFR-11 Cost | Billing and usage pages of every service, 2026-12-10 | Pass: $0 everywhere, usage far inside the free plans |

## 6. Test results summary

| | |
|---|---|
| Functional requirements | **12 of 12 pass** (FR-04 and FR-05 without the atmosphere attribute, decision-log A13) |
| Test cases TC-01 to TC-16 | **16 of 16 pass** |
| Non-functional requirements | **10 pass, 1 out of scope.** NFR-02 passes under A17, NFR-09 under A15; NFR-04 is out of scope (A16) |
| Automated tests (final code) | 464 unit, 248 database and 155 browser tests: **all pass**; CI passed on `main` at `890d9a2` (2026-12-10) |
| Reliability | 20/20 consecutive three-account runs |
| Concurrency | Exactly 1 of 20 (and of 25) simultaneous last-spot joins succeeds; never over capacity |
| Production | `https://broncopickup.me`: workflow passed; 31/31 uptime checks; $0 cost |
| Open defects | None known in the application. Open issues: cpp.edu files the confirmation emails as spam (sender reputation; SPF, DKIM and DMARC pass); the first page load at a 25-user burst took 7.8–9.4 s in each load run |

**Defects found and fixed during testing** (from the stage handoffs, examples):

- Stage 7: a join that waited for the lock past kickoff could still commit (the check used the transaction start time); fixed to the clock after the lock. Stage 9 applied the same fix to editing.
- Stage 8: after sign-out, Next.js kept the previous student's My Games hidden in the page; account changes now end in a full page load.
- Stage 12: every report submission failed (`42P10`: the inserts' `on conflict` clauses didn't match the partial unique indexes); found in review and fixed before merge, with new database tests.
- Stage 13: a browser test opened My Games before the game existed (test bug); message assertions could pass before the message was saved (fixed).
- Stage 13: functions in `iad1` made the first load test fail; moved to `pdx1`.

## 7. What was not tested

- **Firefox** (decision-log A15).
- **A usability study** with representative students (NFR-04, A16).
- **A manual screen-reader pass**; physical tablets (phones: one iPhone).
- **A live demonstration:** the course switched to a recorded presentation, so NFR-03 rests on one 30-minute test session.
- Vercel Instant Rollback (described in the runbook, not exercised).
- The cause of the slow first page load in the load tests (likely Vercel cold starts; not proven).
