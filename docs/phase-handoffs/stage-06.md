# Stage 6 Handoff — Discovery, filters, details

Date: 2026-11-06 · Phase prompt: `implementation-prompts/07-discovery-and-details.md` · Branch: `feat/stage-06-discovery` (from `main` at `c62d604`) · Status: **complete, approved by the owner (2026-11-06)**; All levels rule confirmed as A12

Committed on `feat/stage-06-discovery` (`e568436`) and merged to `main` via PR #8 (2026-11-07).

## Completed work

- **`/games` discovery (FR-03, FR-04)**, replacing the "listings are not connected yet" notice:
  - **What's listed:** upcoming active games from the database, sorted by start time. Started and removed games are never listed (D05). A game drops out at its start time, using database time.
  - **Search:** one box for title, sport and location. Case and extra spaces don't matter; every word must match somewhere (`doubles tennis` finds tennis doubles, not badminton doubles). `%`, `_` and `\` are plain characters.
  - **Filters:** sport, campus date, campus location, skill level, atmosphere and "open spots only", alone or combined. Quick sport chips (All, Tennis, Basketball, Soccer, Volleyball, Badminton) follow the UI reference. "Clear all" resets everything.
  - **URL state:** every search, filter and page is in the URL (`/games?q=…&sport=…&availability=open&cursor=…`). Each change is a new history entry, so Back and Forward step through searches, and a shared link opens the same results. Selects and the date apply as soon as they change; the search applies on Enter or the Search button. Without JavaScript the form still works as a plain GET form.
  - **Pages:** 20 games per page with "Earlier games" / "Later games" links. Pages are keyset-based, so a game filling up or starting doesn't shift or repeat later pages.
  - **States:** loading placeholder; "No games match those filters" (with Clear filters and Create a game); "No upcoming games yet"; a load error with Try again; a notice naming filters in a link that weren't recognized (they're not applied); a notice when a page link no longer fits the filters (results restart at page one); an empty later page offers the first page.
  - **Cards:** sport, skill, atmosphere, date/time in campus time, location, players / capacity, spots left, Open/Full. Organizer name only for signed-in confirmed students; visitors see "Sign in to see who's playing" (A03).
- **`/games/[id]` details completed (FR-07):**
  - Separate fields for date & time, sport, campus location, skill level, atmosphere and status ("Open for players", "Full", "Started"), plus description, organizer, player list (confirmed students), capacity, players and spots left.
  - "Back to games" returns to the last search in this tab (filters and page).
  - Started games stay readable by direct link; removed, missing and malformed ids share "This game isn't available" (Stage 5 behaviour, unchanged).
  - Join/leave is still labelled as Stage 7; nothing pretends to join.
- **Freshness:** discovery and details re-render from the server when the tab regains focus (at most every 15 s). Both pages say open spots are a live count and a spot is yours only once joining is confirmed.
- **Demo fixtures:** `npm run db:seed` now creates 11 games: tennis, basketball, soccer, volleyball and badminton (plus pickleball and frisbee), across seven days, every skill level and atmosphere, open and full. Demo descriptions say they aren't real events; the meeting-point notice still says locations imply no facility access.

### Layers

- `supabase/migrations/20261106000100_discovery.sql`: `public.list_games(...)`, `app_private.skill_filter_matches`, `app_private.search_terms`. Applied to the **local** stack only (`npm run db:reset`).
- `src/domain/discovery-rules.ts`: URL parsing and writing, search normalization, the All levels rule, cursor encoding and the filters fingerprint.
- `src/application/discovery.ts`: `discoverGames` (cursor check, Previous/Next cursors, error mapping). Port `DiscoveryRepository` and `GameListPage` in `ports.ts`; `DiscoveryCard` in `dto.ts`.
- `src/data/discovery-repository.ts`: the `list_games` adapter with runtime validation of rows.
- `src/features/discovery/`: filter form (client), results list, "Back to games" / last-search memory.
- `src/components/layout/refresh-on-focus.tsx`.

### Database

One migration: `20261106000100_discovery.sql`.

- `list_games` is `security definer` with `search_path = ''`, executable by `anon` and `authenticated` only. It validates every input (`VALIDATION` with field errors), filters, counts players, applies the open-spots filter, sorts and pages in one statement, so `total` and the page come from the same snapshot.
- Cards carry no organizer id column, email, description, message, request id or moderation field. `organizer` is null for visitors.
- `skill_filter_matches` has no `set search_path` on purpose: that clause stops PostgreSQL from inlining it, which cost about 30 ms per search in the baseline. It uses only built-in text comparison and is not executable by API roles.
- `supabase gen types` output regenerated (adds `list_games`); the committed file matches the generator.

### Files

New:
- `supabase/migrations/20261106000100_discovery.sql`
- `src/domain/discovery-rules.ts` (+ test), `src/application/discovery.ts` (+ test), `src/data/discovery-repository.ts`
- `src/features/discovery/discovery-filters.tsx` (+ test), `discovery-results.tsx`, `last-search.tsx`
- `src/components/layout/refresh-on-focus.tsx`
- `tests/db/discovery.test.ts`, `e2e/discovery.spec.ts`, `scripts/discovery-baseline.mjs`

Changed:
- `src/app/(app)/games/page.tsx` (real discovery), `src/app/(app)/games/[id]/page.tsx` (FR-07 fields, Back to games, focus refresh).
- `src/application/ports.ts`, `src/application/dto.ts`, `src/data/database.types.ts`.
- `src/components/layout/app-shell.tsx`: the sticky header is now opaque (see Decisions).
- `scripts/seed-local.mjs` (fixtures), `e2e/support/local-stack.ts` (`studentClient` helper), `tests/db/reference-data.test.ts` (anon allowlist now includes `list_games`; new check that the helpers stay private).
- `app/README.md`, `app/supabase/README.md`; dated amendments in `docs/data-and-api-contracts.md`, `docs/requirements-traceability.md` and `docs/decision-log.md` (A12).

## Decisions and deviations

- **"All levels" matching rule — confirmed by the owner, recorded as decision-log A12 (2026-11-06).** No source defined it. A Beginner, Intermediate or Advanced filter also shows games marked All levels (they welcome every level); the All levels filter shows only All levels games; Any level shows everything. It's defined once in SQL and once in the domain, tested for agreement, and explained under the Skill filter ("A level also shows games open to all levels"). Exact matching and "All levels shows every game" were considered and rejected (see A12).
- **No `GET /api/games` route handler.** The contract allows server-rendered pages to call the same services directly; nothing else needs a JSON endpoint yet. The contract's parameters, limits and cursor rules are implemented in `list_games` and the use case. Recorded in the contracts amendment.
- **Date filter is a single campus date** (date picker, today as the earliest choice), not the reference UI's "Today/Tomorrow" list, because the contract specifies `date` as a campus `YYYY-MM-DD`. A past date simply shows no games.
- **`total` count:** the page shows "N games match". Counting every match costs a scan of upcoming games per request; fine at campus scale (see baseline), worth revisiting above roughly 10,000 upcoming games.
- **Opaque sticky header** (outside this stage's files): axe found a contrast failure when the dark hero scrolled under the 90%-opaque header. The header is now fully opaque; nothing else changed.
- **Invalid URL values are refused and named**, not silently dropped or guessed (UC-04 "Invalid filter values are rejected"). The rest of the search still runs.
- **Back to games** uses per-tab `sessionStorage` under a `bp:` key, so it's cleared when the account changes (D07). It's saved again when a game link is followed, because the account-change cleanup runs once right after sign-in.
- The phase prompt names the handoff `phase-07.md`; per your instructions this is `stage-06.md`.

## Validation (actually executed, 2026-11-06, Windows 11, Node 24, Docker Desktop, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **309/309 unit tests** (27 files), build of all routes plus proxy |
| `npm run db:reset` then `npm run test:db` | **200/200** (14 files); 29 new in `discovery.test.ts`, 1 new in `reference-data.test.ts` |
| `npx playwright test` (production build on :3100, local Auth/DB) | **112/112 passed**: 13 new discovery/details tests; the 99 earlier tests still pass |
| `npx vitest run --coverage` | `application/discovery.ts` 100% statements / 100% branches; `domain/discovery-rules.ts` 99/100; `features/discovery/discovery-filters.tsx` 98/86 |
| `npm run test:db:coverage` | `data/discovery-repository.ts` 90/88; `game-repository.ts` 97/94 |
| `node scripts/discovery-baseline.mjs 3000` | see the baseline below; temporary users and games removed |
| `npm run db:seed` | 4 demo accounts, 11 games; checked in the browser: 9 games with open spots listed |
| `grep` of `.next/static` for the secret key's name, its value, `sb_secret_` and `sharp` | 0 / 0 / 0 / 0 |
| After the runs: test users (`bp-e2e-%`, `bp-test-%`, `bp-perf-%`), test games, avatar objects, leftover test triggers | 0 / 0 / 0 / 0 |
| `supabase gen types` diffed against the committed file | identical |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–5 |

What the new tests cover (real local services; only the use-case and form unit tests use fakes):

- **Browse:** only future active games, sorted by `(starts_at, id)`; started and removed games excluded; a game starting 3 seconds later disappears once it starts.
- **Privacy (A03):** visitors get `organizer: null` on every card; students get the display name. The raw JSON for both has no email, organizer id column, request id, removal field, bio, role or message body, and the card keys are exactly the documented set. Visitors still can't read participations directly. Details show no `@cpp.edu` text in the browser.
- **Search:** case and whitespace (tabs, newlines), title/sport label/location label, partial words (`basket`), every word required, `%`/`_`/`\` literal.
- **Filters:** each filter alone; the All levels rule for all four levels; hand-picked combinations; then every skill × atmosphere × availability (30) and every sport × location × date (120) combination compared with what the fixtures say should match. Invalid sport, location, skill, atmosphere, long or wordy searches, limits 0 and 51, half cursors and unknown directions are `VALIDATION`.
- **Paging:** 9 games (3 full, two with the same microsecond start time) walked forward and back with page sizes 1, 2, 3, 5 and 6, with and without the open-spots filter: no gaps, no repeats, full pages except the last, never an empty trailing page, `total` correct, back pages identical. Filling a game on page one doesn't change page two. A cursor from other filters restarts at page one.
- **Campus dates (D04):** on the next fall-back day (25 h) and spring-forward day (23 h): games at midnight, in the repeated hour (both PDT and PST), at 23:30 and just after the next midnight land on the right day. A 24-hour-day implementation would fail two of these.
- **Cards vs details:** for a visitor and a student, every card's players, capacity, spots left, status and start time equal `get_game`'s, and the roster length equals the count.
- **Browser (production build):** visitor results and privacy; filters into the URL, combined, empty state, Back/Back/Forward restoring both results and form values, Clear all; shared links (All levels rule, date + location + atmosphere, two-word search); refused filter values named; 23 games paged 20 + 3 with Later/Earlier and Back; keyboard-only search, filter panel and sport choice with focus kept on the select; card → details (every field, roster, counts equal to the card) → Back to games with the same filters; visitor details without names; started game readable, removed game unavailable; axe (no critical/serious) on results, the empty state and details; no horizontal overflow at 375/768/1024/1440 with filters open and a long title.

### Initial performance baseline (NFR-02 groundwork, not the acceptance test)

Local stack on this laptop, `node scripts/discovery-baseline.mjs 3000`: 3,000 games inserted (1,850 upcoming, 1,000 past, 150 removed; 15,157 memberships; every A07 sport/location pair), then 30 sequential `list_games` calls per scenario through the API (PostgREST), single user:

| Scenario | Matches | p50 visitor / student (ms) | p95 visitor / student (ms) |
|---|---|---|---|
| First page, no filters | 1,850 | 25.1 / 25.8 | 28.0 / 28.6 |
| Open spots only | 1,544 | 24.6 / 27.6 | 28.0 / 28.4 |
| Sport + date | 3 | 15.3 / 14.0 | 17.0 / 16.4 |
| Search "perf soccer" | 299 | 12.9 / 12.8 | 20.3 / 18.4 |
| All six filters | 0 | 12.9 / 12.8 | 16.5 / 16.8 |
| 50 per page | 1,850 | 26.5 / 27.2 | 30.1 / 29.1 |
| Pages 1–10 by cursor | 1,850 | 27.4 | 29.3 |

Query plans (auto_explain inside `list_games`, run as `anon`):
- Sport + open + date: Bitmap Index Scan on `games_sport_starts_idx` (sport, start range and campus day in the index condition), counts by `participations_pkey`; 0.27 ms in the database.
- No filters: sequential scan of `games` (62% of rows match, so the planner rightly skips the index), counts by `participations_pkey`; 10.9 ms.
- Search: 5.3 ms after making the skill rule inlinable (37.6 ms before; that change is in the migration).

**Not verified:**
- 25 simultaneous users and the 2-second target (NFR-02 acceptance, phase 12); a hosted Supabase project or deployment.
- Browsers other than Chromium; manual screen-reader passes.
- The CI workflow (no CI run on this branch; nothing pushed).
- Coverage of the pages, results list and focus refresh (Playwright exercises them but doesn't report coverage).

## Open issues

- **No join/leave yet** (Stage 7). Details say so; nothing simulates a join. My Games is still a placeholder (Stage 8).
- **Fast successive filter changes** each push a history entry, so Back steps through each intermediate filter. By design reading (not observed in tests), the form could briefly show an earlier value while navigations overlap; it always settles on the latest URL.
- **Search is substring-based and accent-sensitive** (`fútbol` won't find `futbol`). Fine for the current labels; revisit if users type accented names.
- **Total count cost** grows with upcoming games (see Decisions).
- Carried over: no cancellation (A05); network-failure wording on edit; npm audit dev-tooling advisories.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running
npm run db:reset
npm run check
npm run test:db             # 200 tests incl. tests/db/discovery.test.ts
npx playwright test         # 112 tests incl. e2e/discovery.spec.ts
npm run db:seed && npm run dev   # open http://localhost:3000/games (signed out, then as a demo student)
node scripts/discovery-baseline.mjs 3000   # optional: performance baseline and query plans
```

## Next stage — Stage 7: Join/leave & capacity (phase 08)

Prerequisites are met:
- `join_game` / `leave_game` (Stage 2) with the 20-way final-slot race test; details page with live counts, status and a clear "Stage 7" placeholder where the Join button goes.
- Discovery cards and details agree on committed counts, so join/leave results can be checked across both views.

Work:
- Join/leave buttons on the details page over the RPCs (no actor in the request), with full/started/organizer states, committed counts after each action and safe retry after a lost response.
- Refresh discovery and details after join/leave; concurrency and cross-view agreement tests (NFR-07).
