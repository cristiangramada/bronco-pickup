# Bronco Pickup Requirements Traceability

All requirements are specified; implementation and verification are pending for this independent build. This package includes no test results from another implementation.

## Functional coverage

- FR-01 → UC-01; implementation phases 03; planned original tests TC-01, TC-02. Status: specified; implementation and verification pending.
- FR-02 → UC-02; implementation phases 05; planned original tests TC-03. Status: specified; implementation and verification pending.
- FR-03 → UC-03; implementation phases 07; planned original tests TC-04, TC-16. Status: specified; implementation and verification pending.
- FR-04 → UC-04; implementation phases 07; planned original tests TC-04, TC-16. Status: specified; implementation and verification pending.
- FR-05 → UC-05; implementation phases 04,06; planned original tests TC-06, TC-07, TC-16. Status: specified; implementation and verification pending.
- FR-06 → UC-06; implementation phases 06; planned original tests TC-08. Status: specified; implementation and verification pending.
- FR-07 → UC-07; implementation phases 07; planned original tests TC-05, TC-06, TC-09, TC-10, TC-11, TC-16. Status: specified; implementation and verification pending.
- FR-08 → UC-08; implementation phases 08; planned original tests TC-09, TC-10, TC-11, TC-16. Status: specified; implementation and verification pending.
- FR-09 → UC-09; implementation phases 02,08; planned original tests TC-08, TC-09, TC-10, TC-11, TC-16. Status: specified; implementation and verification pending.
- FR-10 → UC-10; implementation phase 10 / Stage 11; planned original tests TC-12, TC-13, TC-16. Status: implemented locally; database and browser verification recorded in `docs/phase-handoffs/stage-11.md`.
- FR-11 → UC-11; implementation phases 09; planned original tests TC-06, TC-09, TC-11, TC-14, TC-16. Status: specified; implementation and verification pending.
- FR-12 → UC-12; implementation phases 11; planned original tests TC-15. Status: specified; implementation and verification pending.

## Nonfunctional coverage

- NFR-01 → phases 01,05–12; complete primary workflow at 375/768/1024/1440 pixels without clipping, overlap or horizontal scrolling. Evidence: screenshots and workflow results. Pending.
- NFR-02 → phases 02,07–12; 25 simultaneous users, at least 95% of list/details/My Games/join/leave/message requests within 2 seconds; initial loads within 3 seconds on documented simulated broadband. Evidence: reproducible harness, environment and latency report. Pending.
- NFR-03 → phase 13; full workflow immediately before each scheduled demonstration; 100% successful once-per-minute checks throughout each 30-minute demo/test session. Evidence: timestamped health logs. Test session passed (Stage 14b, 2026-12-10): 31/31 checks. No live demonstration in the final project (recorded presentation).
- NFR-04 → phases 12–13; at least five representative students, at least 80% finish create/find/join/message/My Games unassisted within 10 minutes; average ease rating at least 4/5. Evidence: anonymized observed results. Amended by decision-log A14 (2026-11-24), then A16 (2026-12-10): no usability study in the final project. Out of scope; not claimed as met.
- NFR-05 → phases 01,05–12; zero critical/serious automated accessibility violations, all controls keyboard operable, associated labels, appropriate alt text, WCAG 2.1 AA text contrast. Evidence: axe plus manual keyboard/contrast review. Pending.
- NFR-06 → phases 02,03,05,06,08,10–12; deny every defined unauthorized operation through UI/API/direct database/Storage paths; original TC-02/03/08/13/15 plus expanded role/removed-game checks. Evidence: real authenticated RLS integration results. Pending.
- NFR-07 → phases 02,08–12; exactly one success among at least 20 distinct final-slot join contenders, no overcapacity, 100% view/data agreement after join/leave. Original TC-09/11 plus simultaneous capacity-edit/removal races. Evidence: synchronized real database requests and committed rows. Pending.
- NFR-08 → phases 04,08–12; original TC-16, 20 consecutive primary-workflow runs with three test accounts and correct game/membership/message records. Evidence: isolated run IDs and assertions. Pending.
- NFR-09 → phases 12–13; full workflow on actual latest stable Chrome, Edge, Firefox and Safari at final execution. Record actual versions; WebKit automation alone is not Safari proof. Pending.
- NFR-10 → phases 01–12; production build, TypeScript and lint with zero errors, all unit/integration tests pass, at least 80% statement coverage individually for authentication/creation/filtering/participation/messaging/My Games. Evidence: commands and coverage reports. Pending.
- NFR-11 → phases 01–13 and every sprint end; hosted billing shows $0, measured usage within then-current Supabase/Vercel quotas, no paid AI runtime requirement. Evidence: dated dashboards/terms and configuration audit. Pass for the final sprint (Stage 14b, 2026-12-10).

## Test accounts and integration matrix

Use A organizer, B/C ordinary students, D administrator and V signed out in separate sessions. Add 20 distinct eligible nonmembers for final-slot concurrency. Test own/other resources, current/former/nonparticipant membership, upcoming/full/past/removed games, own/other profile writes and administrator escalation attempts. Confirm sessions through real Auth and keep fixtures isolated. Do not email uncontrolled real addresses. Clean up only run-owned test records.

## Submission gate

Initial Assignment 2 candidate requires verified FR-01–FR-09 and FR-11, responsive core screens, relevant authorization/persistence/concurrency checks, source ZIP, screenshots, original and consolidated planning documents, setup instructions and clearly disclosed remaining features. This is the team's proposed initial-release scope, not an instructor guarantee of grading. Final project acceptance requires all FR/NFR evidence above; no omitted feature is silently dropped.

---

## Status update — Stage 2, 2026-11-05

Database-layer evidence only. UI integration and the remaining verification stay pending in the listed phases. Evidence: `app/tests/db/` (92 tests, local Supabase, real Auth sessions), recorded in `phase-handoffs/stage-02.md`.

- FR-01: eligibility enforced at the Auth boundary (hook + `auth.users` trigger) and confirmation required. Profile bootstrap and retry are done. Sign-up/sign-in UI is pending (Stage 3).
- FR-02: profile schema, own-row RLS, column allowlist, validation and the avatar bucket are done. UI and image processing are pending (Stage 4).
- FR-05/FR-06: `create_game` (atomic organizer membership, idempotent, D04 campus time) and `update_game` (organizer-only, version conflict, attendance floor) are done. UI is pending (Stage 5).
- FR-07: `get_game` details, counts, derived status and the A03 roster projection are done. UI is pending (Stage 6).
- FR-08/FR-09: `join_game`/`leave_game` with row locking, plus a capacity trigger for every writer. The 20-contender race passes three times through the API and once on 20 parallel connections. A capacity-edit-vs-join race also passes. UI is pending (Stage 7).
- FR-10/FR-12: tables and constraints only, default deny. Policies and RPCs are pending (phases 10–11).
- FR-11: own-membership RLS is in place. The My Games query and page are pending (Stage 8).
- NFR-06: database/API bypass tests pass for visitor, student, organizer and administrator identities. App-route tests are pending.
- NFR-07: final-slot race passes at the database level. Cross-view agreement is checked between details, roster and own membership rows; My Games agreement is pending.

---

## Status update — Stage 3, 2026-11-05

Evidence: `app/tests/db/auth-flow.test.ts` (real local Auth + Mailpit), `app/e2e/auth.spec.ts` (production build, real local Auth), unit tests in `app/src/domain/auth-rules.test.ts`, `app/src/application/auth.test.ts`, `app/src/data/auth-gateway.test.ts`. Recorded in `phase-handoffs/stage-03.md`.

- FR-01: implemented and verified locally. Register (exact `@cpp.edu`, A09 8–72 password), email confirmation via `/auth/confirm`, sign-in, sign-out, password reset, safe return paths, and profile bootstrap with retry. Direct Auth API sign-ups with ineligible domains are rejected at the provider boundary. Email confirmation is a format and inbox-control check, not identity verification or SSO. Hosted email delivery (A10) is pending deployment.
- NFR-06: app-route checks added. Visitors are redirected from every protected route (create, edit, room, My Games, profile, admin); students are denied the administrator page; forged, revoked and removed session cookies are treated as signed out. Feature-level authorization for create/edit/join/leave pages follows in their stages (the database already enforces it).
- NFR-05: account pages pass axe (no critical/serious violations), including an error state; fields are labelled, errors are announced and focused, and sign-in works by keyboard alone. Manual screen-reader review is still pending (phase 12).
- NFR-10: coverage for the authentication core: `application/auth.ts` 100%, `domain/auth-rules.ts` 97%, `data/auth-gateway.ts` 85% statements. Server Actions, guards and forms are covered by Playwright, which does not report coverage.

## Status update — Stage 4, 2026-11-05

Evidence: `app/tests/db/profiles.test.ts` and `app/tests/db/storage.test.ts` (real local database and Storage, students' own sessions), `app/e2e/profile.spec.ts` (production build, real local Auth/database/Storage), unit tests in `app/src/domain/profile-rules.test.ts`, `app/src/domain/avatar-rules.test.ts`, `app/src/application/profile.test.ts`, `app/src/data/avatar-image.test.ts` (real image decoding), `app/src/data/profile-repository.test.ts`, `app/src/components/ui/avatar.test.tsx`. Recorded in `phase-handoffs/stage-04.md`.

- FR-02: implemented and verified locally. `/profile` views and edits display name, short bio, preferred sports with one skill level per preferred sport (A08), and an optional avatar (D06) with an initials fallback. Edits persist across reloads and appear in the shell and in game details (`get_game` reads live profile data; the organizer id is unchanged). No games-played/hosted counts are shown. There is no public profile page (D02): other students see only the display name and avatar, and visitors see neither (A03). Messages (phase 10) will use the same `Avatar` component and live profile data.
- NFR-06: profile and avatar bypass tests pass with students' own sessions. A student can't:
  - read or edit another student's profile;
  - change role or id;
  - point their profile at another student's image or a missing one;
  - write, overwrite or delete another student's Storage objects.
  
  Visitors can't read avatars through Storage or through the app's avatar route.
- NFR-05: `/profile` passes axe (no critical/serious violations) in normal and error states. All inputs are labelled, sports are real checkboxes, errors are announced and focused, the form works by keyboard alone, and photos have alt text (empty where the name is printed right next to them). Manual screen-reader review is still pending (phase 12).
- NFR-01: `/profile` has no horizontal overflow at 375/768/1024/1440 px with a long display name.
- NFR-10: coverage for the profile core (statements/branches):
  - `application/profile.ts` 95/92%
  - `domain/profile-rules.ts` 96/93%
  - `domain/avatar-rules.ts` 100/100%
  - `data/avatar-image.ts` 94/90%
  - `data/profile-repository.ts` 92/87%
  - `components/ui/avatar.tsx` 100/89%
  
  Profile Server Actions and form components are covered by Playwright, which does not report coverage.

## Status update — Stage 5, 2026-11-06

Evidence: `app/tests/db/game-management.test.ts` (real local database, students' own sessions, through the same use cases the Server Actions call), `app/e2e/games.spec.ts` (production build, real local Auth/database), unit tests in `app/src/domain/game-rules.test.ts`, `app/src/domain/campus-local-time.test.ts`, `app/src/application/games.test.ts`, `app/src/features/games/game-form.test.tsx`. Recorded in `phase-handoffs/stage-05.md`.

- FR-05: implemented and verified locally. `/games/new` collects title, sport, description, campus date and time, location (only those offering the sport, A07), skill level (A08), atmosphere and maximum players (2–30), with a meeting-point notice. The game and exactly one organizer membership are saved atomically; the confirmation appears only after the commit, on the game's own page, which survives a refresh and a new session. Double submits, duplicated requests and lost responses publish one game.
- FR-06: implemented and verified locally. Only the organizer gets the edit form, until the game starts. Every field can be changed; capacity can't drop below attendance (checked again under the game lock); stale forms get a version conflict instead of overwriting; other students, administrators and visitors are refused by the page, the use case and the database.
- FR-07 (partial): a basic details view at `/games/[id]` shows the saved values, organizer, players, availability, status and the A06 "Updated" note. The full page is Stage 6.
- Create-game activity flow (UML): sign in → open Create → fill fields (client checks) → Publish → server/database validation → atomic insert of game + organizer membership → details page with confirmation; failures keep the input and write nothing.
- NFR-06: create/edit bypass tests pass: spoofed `organizer_id`/`status`/`id` keys, non-organizer and administrator edits, visitor RPC calls and direct table updates are all refused, with the row unchanged.
- NFR-07: concurrent saves from two stale tabs (one wins, one conflicts), duplicated create requests (one game), capacity below attendance, and a forced failure after the game insert (full rollback) are covered. The capacity-edit vs join race from Stage 2 still passes.
- NFR-05: create (normal and error states), details and edit pass axe with no critical/serious violations; a game can be created with the keyboard alone; errors are announced and focused.
- NFR-01: create, details and edit have no horizontal overflow at 375/768/1024/1440 px with long names and titles.
- NFR-10: coverage (statements/branches): `application/games.ts` 100/94%, `domain/game-rules.ts` 100/99%, `domain/campus-local-time.ts` 100/100%, `features/games/game-form.tsx` 87/83%, `data/game-repository.ts` 92/87% (DB run). The Server Actions and pages are covered by Playwright, which doesn't report coverage.

## Status update — Stage 6, 2026-11-06

Evidence: `app/tests/db/discovery.test.ts` (real local database, visitor and students' own sessions, through the same use case and adapter the page uses), `app/e2e/discovery.spec.ts` (production build, real local Auth/database), unit tests in `app/src/domain/discovery-rules.test.ts`, `app/src/application/discovery.test.ts`, `app/src/features/discovery/discovery-filters.test.tsx`, and the baseline script `app/scripts/discovery-baseline.mjs`. Recorded in `phase-handoffs/stage-06.md`.

- FR-03: implemented and verified locally. `/games` lists upcoming active games from `list_games`, sorted by start time, with search over title, sport and location (case and whitespace normalized, every word required, `%`/`_` literal) and Earlier/Later keyset pages. Started and removed games are never listed; a game drops out the moment it starts (database time).
- FR-04: implemented and verified locally. Sport, campus date, location, skill level (All levels rule: decision-log A12), atmosphere and open spots, alone and combined (every skill × atmosphere × availability and sport × location × date combination checked against the fixtures), with Clear all and quick sport chips. Filters live in the URL: shared links, Back and Forward restore them. The open-spots filter runs before paging, so pages stay full and consistent across page boundaries. Campus dates follow D04 on 23- and 25-hour days.
- FR-07: implemented and verified locally. Details show title, description, sport, date/time, location, skill level, atmosphere, organizer, player list (confirmed students only, A03), capacity, players, spots left and status; cards and details agree on every count. Started games stay readable by direct link; removed games are unavailable. No emails or messages in cards or details.
- Discover-game activity flow (UML): open /games → search/filter (URL updates) → database query → cards → open details → Back to games keeps the filters.
- NFR-06: visitors get counts only from `list_games` and `get_game`; participations stay unreadable directly; the discovery helpers aren't executable by API roles; the anon function allowlist is now `get_game`, `health_check`, `list_games`.
- NFR-05: discovery (results, empty state, filters open) and details pass axe with no critical/serious violations; search and filters work by keyboard alone and focus stays on a filter after it applies. A contrast issue in the sticky header (semi-transparent over the dark hero when scrolled) was fixed by making it opaque.
- NFR-01: discovery with open filters and details with a long title have no horizontal overflow at 375/768/1024/1440 px.
- NFR-02 (initial baseline only, not the acceptance test): with 3,000 games (1,850 upcoming, 15,157 memberships) on the local stack, `list_games` through the API took p95 ≤ 30 ms single-user for every scenario. The 25-user acceptance run is still pending (phase 12).
- NFR-10: coverage (statements/branches): `application/discovery.ts` 100/100%, `domain/discovery-rules.ts` 99/100%, `features/discovery/discovery-filters.tsx` 98/86%, `data/discovery-repository.ts` 90/88% (DB run). The page, results list and focus-refresh helper are covered by Playwright, which doesn't report coverage.

## Status update — Stage 7, 2026-11-06

Evidence: `app/tests/db/participation.test.ts` (real local database, students' own sessions through PostgREST, through the same use case the Server Actions call), `app/tests/db/concurrency.test.ts` (Stage 2 races, still passing), `app/e2e/participation.spec.ts` (production build, real local Auth/database), unit tests in `app/src/application/participation.test.ts`, `app/src/features/participation/participation-control.test.tsx` and `app/src/features/participation/actions.test.ts`. Recorded in `phase-handoffs/stage-07.md`.

- FR-08: implemented and verified locally. Signed-in students join from the game's details page and leave before the start, after a confirmation. The button shown always comes from committed state. Each result is announced:
  - joined or left;
  - already joined or not a member (stale tab);
  - full, started or no longer available;
  - organizer can't leave;
  - signed out;
  - not confirmed (lost response; retrying is safe).

  Visitors get "Sign in to join", which returns them to the game. Organizers can't leave their own game.
- FR-09: verified at the database and through the UI. In each case exactly one of the final-slot contenders succeeds and the rest are told the game is full:
  - 20 contenders, three rounds through the API, plus 20 parallel connections (Stage 2);
  - 25 contenders through the application use case.

  Duplicate concurrent joins and leaves, join vs leave, many joiners vs few leavers, join vs capacity reduction (Stage 2), join vs removal and join/leave vs start time never exceed capacity or leave a stale membership.
- FR-11 (data only): the query-derived My Games projection agrees with membership after every successful join/leave, drops removed and started games, and includes hosted games. The page is Stage 8.
- Join-game activity flow (UML): open details → Join → server locks the game, re-checks status, start, membership and capacity → insert → details re-render with the committed roster; failures change nothing and say why.
- NFR-07: cross-view agreement (committed rows, returned result, `get_game` count/roster/spots/status, the visitor view, the `list_games` card, each student's My Games projection and viewer flag) checked after every successful join/leave in the integration suite: 58 checks in the final run, 100% agreement. A 60-step scripted model test compares every step with a reference model. A start-time race found and fixed a real defect: joins waiting for the lock could commit after kickoff (see the contracts amendment).
- NFR-06: join/leave take no actor (naming one is not a callable signature), leave removes only the caller's own row, direct membership writes are refused at the privilege level, only `authenticated` can execute the RPCs, visitors are asked to sign in, and accounts that became unconfirmed or banned are refused even with a valid token.
- D08: leaving revokes message read/post permission in the same commit; starting stops posting; removal stops everything. Messages themselves stay default-deny until phase 10.
- NFR-05: details pass axe (no critical/serious violations) before joining, after joining and with the leave dialog open. Join, the result notice (focused and announced), the leave dialog, Escape to cancel and confirming all work by keyboard alone.
- NFR-01: the join result and leave dialog have no horizontal overflow at 375/768/1024/1440 px with a long title.
- NFR-10: coverage (statements/branches): `application/participation.ts` 100/100%, `features/participation/actions.ts` 100/100%, `features/participation/participation-control.tsx` 97/96%, `data/game-repository.ts` 97/94% (DB run).

---

## Status update — Stage 8, 2026-11-07

Evidence: `app/tests/db/my-games.test.ts` (real local database, students' own sessions through the same adapter and use case the page uses), the agreement checks in `app/tests/db/participation.test.ts` (now reading My Games through the Stage 8 use case), `app/e2e/my-games.spec.ts` (production build, real local Auth/database), unit tests in `app/src/application/my-games.test.ts`, `app/src/domain/my-games-rules.test.ts`, `app/src/data/my-games-repository.test.ts`, `app/src/features/my-games/my-games-results.test.tsx`, `app/src/features/games/actions.test.ts` and `app/src/components/layout/auth-sync.test.tsx`. Recorded in `phase-handoffs/stage-08.md`.

- FR-11: implemented and verified locally. `/my-games` lists every upcoming game the student hosts or has joined, once each, in discovery order, with a Hosting view. Each row shows the role (Hosting/Joined), organizer, campus time, location, committed player count and spots left, and links to the game. Empty, loading, signed-out, refused and error states are in place. Started and removed games drop out at once; started ones stay readable by link.
- NFR-07: My Games now agrees with committed rows, `get_game` and the `list_games` card:
  - after every successful join/leave in the participation suite: **58 checks, 100% agreement**, now also comparing each tracked student's My Games card (count, spots, status, role);
  - after create, join, leave, start-time edit, start and removal in the My Games suite, for each student's whole schedule;
  - in the browser: My Games, details and the discovery card show the same counts after join and leave, reached by the app's own links.
- NFR-06: visitors are signed out (`42501` at the API, redirect on the page); unconfirmed and banned accounts are refused even with a valid token; the function takes no user id (naming one is not a callable signature), and every card a student sees is one they host or belong to. Only `authenticated` can execute it. Switching accounts in one browser tab leaves no trace of the previous student's schedule in the document (full reload on identity change).
- NFR-05: My Games passes axe (no critical/serious violations) with games, in the Hosting view and when empty. The view links are reachable and usable by keyboard and announce the current view (`aria-current`) and game counts.
- NFR-01: no horizontal overflow at 375/768/1024/1440 px with a long title and organizer name; the Open game link stays on screen.
- NFR-10: coverage (statements/branches): `application/my-games.ts` 100/89%, `data/my-games-repository.ts` 100/100%, `domain/my-games-rules.ts` 100/100%, `features/my-games/my-games-results.tsx` 100/94%, `features/my-games/my-game-card.tsx` 100/100%.

## Status update — Stage 9, 2026-11-08 (quality checks and Assignment 2 package)

Evidence: [`acceptance-report.md`](acceptance-report.md) (measured pass/fail/pending per criterion), [`implemented-vs-pending.md`](implemented-vs-pending.md), new tests `app/e2e/release.spec.ts`, `app/e2e/security.spec.ts`, `app/src/features/auth/actions.test.ts`, `forms.test.tsx`, `app/src/server/session.test.ts`, `app/src/data/supabase-proxy.test.ts`, `app/src/proxy.test.ts`, and the start-time race in `app/tests/db/game-management.test.ts`. Recorded in `phase-handoffs/stage-09.md`. All local only (production build, local Supabase, Playwright Chromium 158).

- FR-01–FR-09, FR-11: implemented and verified locally (unchanged scope). FR-06: `update_game` now checks the start time with the database clock after the lock (migration `20261108000100_update_game_start_check.sql`); an edit that waited past kickoff is refused (fails with the old check, passes with the fix).
- FR-10, FR-12: **pending** (final project); labelled placeholders only.
- NFR-01: **pass for the implemented workflow** (create → discover → join → My Games → leave at 375/768/1024/1440 px, 11 screens per width, 0 layout problems). Message step pending.
- NFR-02, NFR-03, NFR-04, NFR-09, NFR-11: **pending**, not run (need a deployment, real participants and real browsers; no hosted services yet).
- NFR-05: **pass for the implemented workflow**: 0 serious/critical axe findings on 44 workflow screen checks, keyboard-only workflow at 375 and 1440 px with visible focus, labels and alt text checked. Messaging screen and a manual screen-reader pass pending.
- NFR-06: **pass for the implemented operations**: database bypass matrix re-run (237/237), plus cache isolation (private/no-store HTML and RSC, no cross-account leak), auth expiry while pages are open (nothing written) and secrets (none in any browser script). Message/report authorization pending.
- NFR-07: **pass**: exactly 1 of 20 simultaneous final-slot joins (3 API rounds, plus 20 direct connections), 1 of 25 through the use case; 58/58 cross-view agreement checks.
- NFR-08: **partial**: 20 consecutive passing browser runs of the workflow without messaging, two fresh accounts per run. Message step and a fixed three-account run pending.
- NFR-10: **pass for the implemented modules**: lint/typecheck/build clean; 432 unit, 237 database, 144 browser tests pass; statement coverage (unit / unit + database): authentication 81.4% / 88.2%, game creation 86.1% / 94.8%, filtering 82.0% / 86.0%, participation 98.6%, My Games 100%. Messaging module pending.
- Submission gate (above): source ZIP, screenshots, setup README, original and consolidated planning documents and the implemented-vs-pending checklist are prepared in `deliverables/assignment-2/` (local, not committed, not submitted).

---

## Status update — Stage 10, 2026-11-24

- The team decision to remove atmosphere (decision-log A13) is applied. The active game contract now includes sport, location, skill level, capacity and availability only; the original requirement and earlier stage records remain historical authority.
- FR-03/FR-04: the active discovery contract has five filters (sport, date, location, skill and open spots). URL parsing, filtering, cards, details, My Games, create/edit forms, fixtures and tests no longer expose atmosphere.
- Database: migration `app/supabase/migrations/20261123100000_remove_atmosphere.sql` removes the `games.atmosphere` column and constraint and rewrites the dependent trigger, parser, game write/detail, discovery and My Games functions. The discovery RPC no longer accepts an atmosphere argument.
- Validation (2026-11-24, local stack and CI): `npm run check` clean with 431 unit tests; generated types match the migrations; 237/237 database tests; 145/145 browser tests. Details: [`phase-handoffs/stage-10.md`](phase-handoffs/stage-10.md).

## Status update — Stage 11, 2026-11-28

Evidence: `app/tests/db/game-rpcs.test.ts` ("game-room messaging"), the default-deny checks in `app/tests/db/games-security.test.ts`, `participation.test.ts` and `reference-data.test.ts`, and `app/e2e/messaging.spec.ts`. Recorded in [`phase-handoffs/stage-11.md`](phase-handoffs/stage-11.md).

- FR-10: implemented and verified locally. Current participants, including the organizer, read and send saved messages in `/games/[id]/room`; history is paged and ordered by `(created_at, id)`; new messages reach the other player by 4-second polling; a retried send posts once. Posting stops at the start; history stays readable.
- NFR-06: the `messages` table stays default-deny to every API role; only `list_game_messages` and `send_message` (authenticated, membership checked on every call) reach it. Visitors, nonparticipants and players who left get no message bodies. A direct insert with a forged timestamp is refused.
- NFR-07: retries reuse one request id per message, so a repeated send returns the saved message instead of a duplicate.
- Pending for Stage 13: a removed-message test, an HTML-looking-text test, the three-account workflow with the message step (NFR-08), axe/responsive checks of the room (NFR-01/NFR-05) and messaging coverage (NFR-10).
- Validation (2026-11-28, local stack and CI): `npm run check` clean with 431 unit tests; generated types match; 240/240 database tests; 149/149 browser tests.

## Status update — Stage 14a, 2026-11-28 (staging deployment)

Evidence: [`phase-handoffs/stage-14a.md`](phase-handoffs/stage-14a.md); setup and inventory in [`deployment-runbook.md`](deployment-runbook.md). Staging: `https://bronco-pickup-staging.vercel.app` on hosted Supabase `bronco-pickup-staging` with all 13 migrations (14 after Stage 12, see below).

- FR-01: registration, confirmation, sign-in and password reset work on staging with a real `@cpp.edu` inbox; ineligible domains (including `@student.cpp.edu`) are refused by the hosted Auth hook. A10 email delivery: SPF, DKIM and DMARC pass, but cpp.edu put the confirmation email in quarantine and the reset email in Junk. Inbox placement and the second inbox's folder are pending.
- FR-03, FR-06–FR-11 (hosted smoke): one two-account run on staging (create, discover, nonparticipant blocked from the room, join, messages both ways, My Games, leave, room access revoked) passed, reported by the owner.
- NFR-06: on staging, a visitor reading `public.messages` through the Data API is refused; no secret key appears in the browser scripts checked.
- NFR-03, NFR-11: still pending (Stage 14b): no uptime checks run, billing dashboards not reviewed. Staging uses free plans only.
- NFR-02, NFR-04, NFR-09: still pending (Stage 13), now possible against the staging URL.

## Status update — Stage 12, 2026-11-28

Evidence: `app/tests/db/moderation.test.ts` and `app/e2e/moderation.spec.ts`. Recorded in [`phase-handoffs/stage-12.md`](phase-handoffs/stage-12.md).

- FR-12: implemented and verified locally. Signed-in students report active games and messages they can read through `submit_report` (one report per student and target); administrators review `/admin/reports` and dismiss or remove through `list_reports` and `resolve_report`. A removed message disappears from an open room on the next poll; a removed game leaves details and discovery.
- NFR-06: the administrator role is read from the protected profile row; students and visitors can't list or resolve reports; reports stay default-deny to every API role; a student can't report a message they can't read.
- NFR-07: a repeated resolution returns `unchanged`; the opposite resolution returns `VERSION_CONFLICT`; removal locks the game row. Two administrators resolving at the same moment isn't tested.
- NFR-05: the report and review dialogs use the shared native dialog and labelled fields; axe, responsive and keyboard checks of these screens are pending (Stage 13).
- NFR-10: `npm run check` clean with 431 unit tests; generated types match; 247/247 database tests; 151/151 browser tests (2026-11-28, local stack).
- Staging (after merge, 2026-11-28): migration applied; the three RPCs and the `reports` table refuse visitors; the owner, as a staging administrator, reported a message and removed it through `/admin/reports`.

## Status update — Stage 13, 2026-12-05 (final acceptance, local part)

Evidence: [`phase-handoffs/stage-13.md`](phase-handoffs/stage-13.md) and the Stage 13 part of [`acceptance-report.md`](acceptance-report.md). Local stack, except NFR-02, which ran against staging.

- FR-10, FR-12: re-verified in the three-account workflow (`app/e2e/acceptance.spec.ts`): messages both ways with polling, report → administrator removal, removed message leaves open rooms. HTML-looking message text stays text (database, browser and component tests). The Stage 11 pending items (removed-message, HTML-looking text, three-account run, room axe/responsive, coverage) are done.
- NFR-01: the four-width workflow (`app/e2e/release.spec.ts`) now includes the game room; 15 screens per width, 0 layout problems; report dialog, admin queue and review dialog checked at four widths (`app/e2e/moderation.spec.ts`). Pass locally (Chromium, emulated viewports).
- NFR-02: measured on staging, 25 simultaneous users × 8 rounds (`app/scripts/load-test/run.mjs`), 0 errors in 1,800 checked requests. With functions in `pdx1` next to the database, every request group is 100% within 2 s; initial page loads on throttled broadband: 29/30 within 3 s, 1 at 7.8 s at the 26-user start. Run 2: one page load over 3 s. The first run, with functions in `iad1`, failed both parts. Run 3 (2026-12-10, `pdx1`) repeated it: requests within the gate, 29/30 page loads, the same first-load delay. Page loads are judged at 95% within 3 s from decision-log A17 (2026-12-10): runs 2 and 3 pass (96.7%). **Pass per A17.**
- NFR-04: out of scope for the final project (decision-log A16, 2026-12-10; supersedes the NFR-04 part of A14). No usability study; not claimed as met.
- NFR-05: 0 serious/critical axe findings on all workflow screens, room and moderation screens included; keyboard-only run sends a message and files a report. Pass for the automated and keyboard checks; manual screen-reader pass pending.
- NFR-06: messaging/moderation bypass tests pass; cache isolation extended to the room and `/admin/reports`; no unsafe rendering; no secrets in browser code. Pass.
- NFR-07: 20-way final-slot races and 58/58 cross-view checks re-run on the current code. Pass.
- NFR-08: 20/20 consecutive three-account runs (`app/e2e/acceptance.spec.ts --repeat-each=20 --workers=1 --retries=0`) with game, participant and message rows checked at each step, account switches and the report → removal flow. Pass (local).
- NFR-09: Real Chrome 158.0.8127.108 and Edge 158.0.4370.61 pass the workflow locally (18/18). Safari 27.2 on macOS 27.2.1 and Safari on iOS 27.2.1 pass the whole workflow on staging (manual two-device run, 2026-12-10). Amended by decision-log A15 (2026-12-10): judged on Chrome, Edge and Safari; Firefox not tested. **Pass per A15.**
- NFR-10: lint, typecheck and build clean; all suites pass; messaging 86.7% unit / 96.7% combined statements, every critical module ≥ 80%. Pass.
- NFR-03, NFR-11: Stage 14b.

## Status update — Stage 14b, 2026-12-10 (production)

Evidence: [`phase-handoffs/stage-14b.md`](phase-handoffs/stage-14b.md) and the Stage 14b part of [`acceptance-report.md`](acceptance-report.md). Production is the staging environment at `https://broncopickup.me` (decision-log A18), functions in `pdx1`.

- FR-01: on production, an `@example.com` registration is refused with the readable message; the reset email arrives from `no-reply@broncopickup.me` and the reset works. Email links now use `https://broncopickup.me` (Supabase Site URL and `NEXT_PUBLIC_SITE_URL`).
- FR-03, FR-05, FR-07–FR-12 (hosted): one manual three-account run on production (create a tennis game, two students join, room messages, My Games, report → administrator dismiss, leave → room closed) passed, reported by Cristian (MacBook, Safari, 18:38–18:45).
- NFR-03: test session 1 on production, 2026-12-10 19:20–19:50 Pacific: 31 of 31 once-a-minute checks of `/api/health/ready` succeeded (185–558 ms, `pdx1`); the three-account workflow passed at 18:38–18:45, about 35 minutes before (the start waited for the campus DNS). Pass. No live demonstration remains: the professor replaced the live presentations with a recorded one (about 2026-12-03, because of a rain hazard), so the final project has no live demonstration.
- NFR-06: no secret key in the browser scripts on production; the secret key isn't on Vercel.
- NFR-11: pass for the final sprint (2026-12-10): Supabase Free with spend cap and $0.00 invoices, Vercel Hobby, Resend $0/mo, domain free with auto-renew off; usage far inside the free plans (Supabase database 0.028 GB, egress 0.039 GB; Vercel transfer 133.85 MB of 100 GB). Namecheap and GitHub $0 as stated by Cristian. No paid AI at runtime.

## Status update — final package, 2026-12-10

The current, consolidated traceability matrix (FR → use case → Exercise 8 test cases → automated tests → hosted checks → status, and NFR → method → result) is in [`test-plan-and-results.md`](test-plan-and-results.md), sections 4–5. The status lines at the top of this file are the original plan; the dated updates above record how each stage changed it.
