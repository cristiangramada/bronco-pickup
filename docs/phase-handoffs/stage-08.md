# Stage 8 Handoff — My Games

Date: 2026-11-07 · Phase prompt: `implementation-prompts/09-my-games.md` · Branch: `feat/stage-08-my-games` (from `main` at `b8aab31`) · Status: **complete locally, waiting for the owner's approval**

Committed on `feat/stage-08-my-games` and proposed in a pull request into `main` (2026-11-08); the owner reviews and merges.

## Completed work

- **My Games page (FR-11)** at `/my-games`, replacing the "planned for Stage 8" placeholder, following `BroncoPickup-UI.html`:
  - **Upcoming** (default): every game the student hosts or has joined that hasn't started, **once each**, in discovery order (start time, then id).
  - **Hosting** (`/my-games?view=hosting`): only the games they organize. The view links show both counts and mark the current view (`aria-current`).
  - **Each row:** date tile, Hosting/Joined badge, sport, Full badge when full, title, campus date and time, location, committed "n of max players", spots left, "Hosted by you" or "Hosted by <name>", and an **Open game** link to `/games/[id]`.
  - **States:** loading (skeleton), empty Upcoming ("Your schedule is wide open" → Discover games), empty Hosting (→ Create a game), signed out (sign-in link back here), refused account (the database's reason), load error (Try again), a page past the end, a cursor from another view (first page with a notice), an unknown view (Upcoming with a notice). Visitors are redirected to sign-in, as before.
  - **Paging:** Later/Earlier games links, 20 per page, the same keyset paging as discovery.
- **Derived, never stored.** The new database function `list_my_games` reads the caller's own membership rows `UNION` the games they organize, keeps only active games that haven't started (database time), and returns `list_games`-shaped cards plus `is_organizer`. A join, leave, edit, start or removal shows up the moment it commits.
- **Freshness (phase step 3):**
  - Create and edit now revalidate every page after a committed save, as join and leave already did. Failed or refused saves don't.
  - The page renders per request with the student's own session and is served `Cache-Control: private`; it re-renders when the tab regains focus.
- **Account switching can't leak a schedule.** The Stage 8 browser test found that after sign-out and sign-in as another student in the same tab, the first student's My Games was **still in the page's DOM, hidden**. Next.js 16 with Cache Components keeps up to three visited pages mounted but hidden (React Activity), and sign-in/sign-out were client navigations. Fixed:
  - Sign-in and email confirmation return the next path instead of redirecting, and the form loads it as a **full page load**. Without JavaScript, a "Continue" link is shown. The sign-in page's "already signed in" branch does the same instead of a server redirect: that branch also renders right after the sign-in action and would otherwise race the form.
  - Sign-out signs out, then loads `/sign-in?signed_out=1` in full. Before hydration it is still a plain form POST that redirects.
  - Safety net: `AuthSync` reloads a tab in full when the account it rendered for changes any other way (for example a switch made in another tab). Only the first full load in a document counts (`src/lib/full-load.ts`), so the safety net can't override the page a form chose.
- **Agreement tests switched to the Stage 8 use case** (your request): the Stage 7 `myGames()` helper in `tests/db/participation.test.ts` now reads My Games through `loadMyGames` → `list_my_games`, following every page. After every successful join/leave it also compares each tracked student's My Games **card** (count, spots left, status, role) with committed rows, `get_game` and the `list_games` card.

### Layers

- `supabase/migrations/20261107000100_my_games.sql`: `public.list_my_games(p_view, p_limit, p_cursor_starts_at, p_cursor_id, p_direction)`. Applied to the **local** stack only (`npm run db:reset`).
- `src/domain/my-games-rules.ts`: views, URL parsing, links, cursor fingerprint.
- `src/application/my-games.ts`: `loadMyGames` (outcomes: page, `signed_out`, `forbidden`, `error`). `src/application/keyset.ts`: cursor handling now shared with discovery (`discoverGames` uses it; behaviour unchanged).
- `src/application/ports.ts`: `MyGamesRepository`, `MyGamesListPage`. `src/application/dto.ts`: `MyGameCard`.
- `src/data/my-games-repository.ts`: adapter, validates rows with zod (card schema shared with the discovery adapter).
- `src/features/my-games/`: `MyGamesResults`, `MyGamesViews`, `MyGameRow`. `src/app/(app)/my-games/page.tsx`: the page.
- `src/features/games/actions.ts`: revalidation after committed create/edit.
- Auth (full page load on account change): `src/lib/full-load.ts`, `src/features/auth/continue.tsx`, `src/features/auth/sign-out-form.tsx`, `src/app/(auth)/sign-in/page.tsx`, `src/features/auth/actions.ts` (`signInAction`/`confirmEmailLinkAction` return `continueTo`; new `signOutNowAction`), `src/application/auth.ts` (`FormResult.continueTo`), `src/domain/auth-rules.ts` (`SIGNED_OUT_PATH`), `src/components/layout/account-area.tsx`, `require-auth.tsx`, `auth-sync.tsx`.

### Files

New:
- `supabase/migrations/20261107000100_my_games.sql`
- `src/domain/my-games-rules.ts` (+ test), `src/application/my-games.ts` (+ test), `src/application/keyset.ts`, `src/data/my-games-repository.ts` (+ test)
- `src/features/my-games/my-game-card.tsx`, `my-games-results.tsx` (+ test)
- `src/lib/full-load.ts`, `src/features/auth/continue.tsx`, `sign-out-form.tsx` (+ `continue.test.tsx`), `src/components/layout/auth-sync.test.tsx`, `src/features/games/actions.test.ts`
- `tests/db/my-games.test.ts`, `e2e/my-games.spec.ts`

Changed:
- `src/app/(app)/my-games/page.tsx` (placeholder → page)
- `src/application/{discovery,dto,ports,auth}.ts`, `src/data/discovery-repository.ts` (exports the card parser), `src/domain/{discovery-rules,auth-rules}.ts`
- `src/features/games/actions.ts`, `src/features/auth/{actions.ts,sign-in-form.tsx,confirm-link-form.tsx}`, `src/app/(auth)/sign-in/page.tsx`, `src/components/layout/{account-area,require-auth,auth-sync}.tsx`
- `src/data/database.types.ts` (regenerated: `list_my_games` added, nothing else changed)
- `tests/db/participation.test.ts` (helper switched to the use case), `e2e/auth.spec.ts` (expected the old placeholder; now the empty schedule)
- `app/README.md`, `app/supabase/README.md`; dated amendments in `docs/data-and-api-contracts.md` and `docs/requirements-traceability.md`

## Decisions and deviations

- **Server-rendered page calling the use case instead of `GET /api/my-games`**, as `/games` does since Stage 6 ("server-rendered pages call the same services directly"). Nothing else consumes a JSON endpoint yet. Recorded in the contracts amendment.
- **Views as links, not ARIA tabs.** The UI reference uses a `tablist`, but each view is its own URL (reload, Back and sharing keep it). A `nav` of links with `aria-current` is the honest pattern for navigation; ARIA tabs would also need arrow-key handling.
- **Union in the database** rather than relying only on the organizer's membership row: the phase asks for "games organized by the current user and games they joined, deduplicated". `UNION` does both; a test temporarily changed to `UNION ALL` (applied locally, then restored) fails the deduplication test.
- **Rows show "Hosted by <name>"** in addition to the reference's sport badge, because the phase asks for truthful organizer information.
- **Auth flow change (Stage 3 code) was needed for the Stage 8 exit gate** ("each student sees only their own schedule"; "account switches never leak a schedule"). It changes how the next page is loaded, not who is signed in: identity is still decided only on the server, and `continueTo` is still `safeNextPath`'s result (checked again in the browser).
- **"Eventual moderation actions" (phase step 3):** removal already drops a game from My Games at once because the list is derived (tested with a removal). The moderation UI (phase 11) should call `revalidatePath("/", "layout")` after a removal, like the other mutations.
- The phase prompt names the handoff `phase-09.md`; per your instructions this is `stage-08.md`.

## Validation (actually executed, 2026-11-07, Windows 11, Node 24, Docker Desktop, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **385/385 unit tests** (37 files), build of all routes plus proxy (`/my-games` is a partial prerender: only the "Checking your account…" shell is static) |
| `npm run db:reset` then `npm run test:db` | **236/236** (16 files): 12 new in `my-games.test.ts`; the 224 earlier tests still pass, including the Stage 7 participation suite with its helper switched to the Stage 8 use case |
| Participation agreement checks (same suite, run with `--silent=false`) | **58 cross-view agreement checks, 100% agreement**, now including each tracked student's My Games card |
| `npx playwright test` (production build on :3100, local Auth/DB) | **134/134 passed**, twice: 8 new My Games tests; the 126 earlier tests still pass (one Stage 3 assertion updated: it expected the My Games placeholder) |
| `npx playwright test e2e/auth.spec.ts e2e/my-games.spec.ts --repeat-each=3` | **102/102** (flakiness check after the sign-in/sign-out changes) |
| Mutation check: `list_my_games` with `UNION ALL` (applied locally, then restored) | the deduplication test **fails**; passes with `UNION` |
| Experiment: the old soft sign-out (new behaviour temporarily disabled, rebuilt, then restored) | 0 document loads during sign-out and **the previous student's My Games list still in the sign-in page's DOM**; with the fix, the browser test asserts it is gone |
| `npx vitest run --coverage` (statements/branches) | `application/my-games.ts` 100/89; `data/my-games-repository.ts` 100/100; `domain/my-games-rules.ts` 100/100; `application/keyset.ts` 100/100; `features/my-games/my-games-results.tsx` 100/94; `my-game-card.tsx` 100/100; `features/auth/continue.tsx` 100/100; `sign-out-form.tsx` 92/83; `components/layout/auth-sync.tsx` 97/100; `lib/full-load.ts` 87/63; `features/games/actions.ts` 94/100; `application/discovery.ts` 100/100 (after the keyset refactor) |
| `supabase gen types typescript --local --schema public` diffed against the committed file | identical (`list_my_games` added) |
| `grep` of `.next/static` for the secret key's name, its value, `sb_secret_` and `sharp` | 0 / 0 / 0 / 0 |
| After the final database run: test users (`bp-e2e-%`, `bp-test-%`, `bp-perf-%`), non-demo games, avatar objects, leftover test triggers | 0 / 0 / 0 / 0 |
| `npm run db:seed` | 4 demo accounts, 11 games (unchanged) |
| Screenshots of `/my-games` as `demo-student-b` at 1440 and 375 px (production build) | checked by eye: rows, badges, counts and campus times correct; nothing overflows the content area (see Open issues for a sidebar name) |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–7 |

What the new database tests cover (real local services, students' own sessions; privileged SQL only to move start times, remove games, make accounts ineligible or read rows):

- **Inclusion and deduplication:** hosted + joined games, once each (the organizer's own membership row doesn't duplicate it); Hosting shows only hosted games; a student with nothing gets an empty schedule with zero counts.
- **Order:** the same order as discovery, including ties at the same start time (by id).
- **Agreement:** for each student's whole schedule, every card matches committed rows, `get_game` (count, spots, status, start, title, viewer flags, organizer name) and the `list_games` card.
- **Mutations:**
  - leaving removes a joined game immediately, and the host's card shows the freed spot; the organizer can't leave, so a hosted game stays;
  - an edited start time moves the game for the host and a player;
  - started and removed games drop out for everyone (started ones stay readable with status `past`, removed ones are unavailable);
  - a game is listed until the database clock passes its start.
- **Paging:** 7 games in pages of 3 (and the Hosting view in pages of 2) cover the schedule once, in order; Earlier games returns the previous page; a cursor from the other view restarts at page 1; a forged cursor only moves within the caller's own schedule.
- **Authorization:**
  - visitors are `UNAUTHENTICATED` (and get `42501` at the API);
  - naming another user (`p_user_id`) is not a callable signature (`PGRST202`), and every card each student sees is one they host or belong to;
  - only `authenticated` can execute the function (not `anon`, not `service_role`), and students still read only their own membership rows;
  - unconfirmed and banned accounts are `FORBIDDEN` with a still-valid token;
  - a malformed view, limit, cursor or direction is a `VALIDATION` error.

Browser tests (production build):

- **Create, join, leave through the app:**
  1. A new organizer's My Games is empty (axe clean).
  2. They create a game through the form; the sidebar link (client navigation) shows it once, as Hosting, "1 of 4 players · 3 spots left · Hosted by you", 5:30 PM, and under Hosting.
  3. A second student joins on the details page; their My Games shows Joined, "2 of 4 · Hosted by Maya Organizer". A reload keeps it, Open game shows 2 / 4 on details, the discovery card shows 2 of 4, and the organizer's reload shows 2 of 4.
  4. The student leaves; their My Games (by link) is empty again and the organizer's shows 1 of 4. The committed rows agree at each step.
- **Edits, start and removal:** editing a start time through the form reorders My Games (reached by link) and shows the new time; a game moved into the past and a removed game drop out after reload; the view links' counts update.
- **Account switching in one tab:** after sign-out, the previous student's game title is nowhere in the document; `/my-games` asks visitors to sign in; a second student signing in sees only their own game, also after Discover → My Games links and Back/Forward.
- **Accessibility and layout:** the view links work by keyboard (`aria-current` on the current view); axe passes with games, in the Hosting view and when empty; an unknown view is explained; the response is `Cache-Control: private`; no horizontal overflow at 375/768/1024/1440 px with a long title (the Open game link stays on screen).

### Service costs and usage

Everything ran on the local Supabase stack in Docker and the local Node server, at no cost. No hosted Supabase project, Vercel deployment or email provider was used in this stage.

**Not verified:**
- 25 simultaneous users and the 2-second target for My Games (NFR-02 acceptance, phase 12).
- A hosted Supabase project or deployment; browsers other than Chromium; manual screen-reader passes.
- The CI workflow (nothing pushed).
- Sign-in without JavaScript after this change: it is designed to show a "Continue" link instead of redirecting, but no test runs the app with JavaScript disabled.
- The pages are covered by Playwright, which doesn't report coverage.

## Open issues

- **For Stage 9: `update_game` still checks the start time with `now()` instead of `clock_timestamp()` after the lock** (carried from Stage 7, deliberately out of scope here). An edit that started just before kickoff and waited for the game lock could commit after the start. One-line fix plus a race test like the join/leave one.
- **For Stage 9: on phones the Join/Leave card sits below the description and player list on the game details page** (carried from Stage 7, deliberately out of scope here). It works, but students have to scroll to find Join. Candidate: a short Join bar near the top on small screens, in the responsive pass.
- **Sidebar: a long display name runs past the sidebar's edge at desktop widths** (seen in the 1440 px screenshot: "Demo Student B (local demo)"). Pre-existing shell code (Stages 3–4), not changed here; candidate for the Stage 9 responsive pass.
- Sign-in, email confirmation and sign-out now cost one full page load (by design). The previous soft navigation was faster but left the previous account's pages hidden in the tab.
- No notification when the organizer edits or removes a game you joined (out of scope; A06 "Updated" note only).
- Carried over: no cancellation (A05); fast successive filter changes push several history entries; search is accent-sensitive; npm audit dev-tooling advisories.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running
npm run db:reset            # applies 20261107000100_my_games.sql
npm run check
npm run test:db             # incl. tests/db/my-games.test.ts and the switched participation agreement checks
npx playwright test         # incl. e2e/my-games.spec.ts
npm run db:seed && npm run dev
```

Demo: sign in as `demo-student-b@cpp.edu` (password `LOCAL_SEED_PASSWORD` in `.env.local`), open **My Games**, join a game from **Discover**, and come back through the sidebar: it is listed as Joined with the new count. Leave it and it's gone. Create a game: it is listed as Hosting, and under **Hosting**. Sign out and sign in as `demo-student-c@cpp.edu`: only C's games are listed.

## Next stage — Stage 9: Quality checks & Assignment 2 package (phase 12, relevant parts)

Prerequisites are met: FR-01–FR-09 and FR-11 are implemented and verified locally, and My Games agrees with details, discovery and committed rows.

Work:
- The two open issues marked "for Stage 9" above (`update_game` start check; phone Join placement).
- Playwright at 375/768/1024/1440 + axe + keyboard over the whole create → browse → join → My Games flow; screenshots; source ZIP; setup README; implemented-vs-pending checklist (messaging, moderation and final acceptance pending).
