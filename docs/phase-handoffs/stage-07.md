# Stage 7 Handoff — Join/leave & capacity

Date: 2026-11-06 · Phase prompt: `implementation-prompts/08-participation-and-capacity.md` · Branch: `feat/stage-07-participation` (from `main` at `0b2acb2`) · Status: **complete, approved by the owner (2026-11-07)**

Committed on `feat/stage-07-participation` and proposed to `main` in a pull request; the owner reviews and merges.

## Completed work

- **Join and leave on `/games/[id]` (FR-08)**, replacing the "planned for Stage 7" note:
  - **Signed-in students** see **Join this game** while spots are open. Members see "You're on the player list" and **Leave game**, which asks first ("Leave this game?": Stay in the game / Leave game).
  - **Full games** show a disabled **Game is full** button with the reason. **Started games** show no control.
  - **Organizers** see their Edit link and a note that they count as a player and can't leave.
  - **Visitors** get **Sign in to join**, which brings them back to the game.
  - **Missing profile:** a student whose profile is missing gets an explanation instead of a button that would fail.
- **Only committed state is shown.** The button comes from the server's read of the game. A result appears only after the server answers. The page then re-renders from committed rows in the same response: roster (with "(you)"), counts, spots left, status and button. Discovery and other visited pages refetch on the next visit.
- **Every outcome is explained**, announced and focused:
  - You're in / You left this game.
  - You're already on the player list / You weren't on the player list (a stale tab; nothing changed).
  - This game is full (someone took the last spot; you weren't added).
  - This game has started (nothing changed).
  - This game isn't available (missing or removed; the page then shows the unavailable view).
  - You can't join/leave this game (the database's reason: organizer leaving, unconfirmed or banned account).
  - You're signed out (with a sign-in link).
  - **Join/Leave not confirmed** (lost response or service down). The message says retrying is safe: it can't add you twice.
- **Double clicks** send one request: the button is busy and disabled, with a re-entry guard. The database would treat a second request as an unchanged retry anyway.
- **Capacity (FR-09)** is enforced only in the database, under the game row lock. No count or user id comes from the browser.
- **Start-time fix:** `join_game`/`leave_game` now check the start against `clock_timestamp()` after taking the lock. Before, a join that started a moment before kickoff and waited for the lock could commit after the game had started. A test reproduces it: 5 of 5 waiting calls committed with the old check, 0 of 5 with the new one.
- **Message permission (D08):** `app_private.can_read_game_messages` and `can_post_game_message` are derived from the current membership row on every call. Leaving revokes access in the same commit, the start stops posting, and removal stops everything. They're internal until phase 10 attaches them to the messages policies; messages stay default-deny.
- **My Games data (FR-11, data only):** the integration tests derive each student's My Games from their own membership rows plus active, future games. They check it after every join/leave. The page itself is Stage 8.

### Layers

- `supabase/migrations/20261106000200_participation.sql`: `join_game`/`leave_game` replaced (same signatures, grants and result), plus the two message-permission helpers. Applied to the **local** stack only (`npm run db:reset`).
- `src/application/participation.ts`: `changeParticipation`, `failureOutcome`, `isDefinite`, `ParticipationOutcome`. It uses the existing `ParticipationRepository` port and `createParticipationRepository` adapter (Stage 2), unchanged.
- `src/features/participation/actions.ts`: `joinGameAction`, `leaveGameAction` (Server Actions). They check the session, run the use case, and call `revalidatePath("/", "layout")` after a definite outcome.
- `src/features/participation/participation-control.tsx`: the control. It clears its notice and dialog when Cache Components hide the page, so a stale result isn't shown when you come back.

### Files

New:
- `supabase/migrations/20261106000200_participation.sql`
- `src/application/participation.ts` (+ test)
- `src/features/participation/actions.ts` (+ test), `participation-control.tsx` (+ test)
- `tests/db/participation.test.ts`, `e2e/participation.spec.ts`

Changed:
- `src/app/(app)/games/[id]/page.tsx`: the control, per-state notes, "(you)" in the roster.
- `src/features/discovery/discovery-results.tsx`: comment only.
- `app/README.md`, `app/supabase/README.md`. Dated amendments in `docs/data-and-api-contracts.md` and `docs/requirements-traceability.md`.

`src/data/database.types.ts` is unchanged: no public signature changed, and the generator output still matches the committed file.

## Decisions and deviations

- **Server Actions instead of `POST /api/games/[id]/join|leave`**, as for every other mutation since Stage 3: same-origin POSTs protect the cookie session from CSRF. Recorded in the contracts amendment.
- **Removed and missing games share one answer** ("This game isn't available"), as the contracts require. The phase prompt's "removed" outcome is this one.
- **Unexpected errors are treated as "not confirmed"** rather than as definite failures. Retrying is always safe, so the conservative message never misleads.
- **Leave asks for confirmation.** Leaving a nearly full game can lose the spot for good; joining needs no confirmation.
- **Message-permission helpers were added now but not granted.** The phase asks that leaving change message permission in the database before messaging exists. Defining permission as a live membership check gives phase 10 a tested contract without opening the messages table.
- **My Games projection lives in the tests for now.** Stage 8 owns the use case and page. The agreement tests should then switch to that use case and run again.
- **`update_game` still checks the start with `now()`.** The same lock-wait window exists for an edit started just before kickoff. It's Stage 5 code and outside this stage, so it's listed under Open issues.
- The phase prompt names the handoff `phase-08.md`; per your instructions this is `stage-07.md`.

## Validation (actually executed, 2026-11-06, Windows 11, Node 24, Docker Desktop, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **347/347 unit tests** (30 files), build of all routes plus proxy |
| `npm run db:reset` then `npm run test:db` | **224/224** (15 files); 24 new in `participation.test.ts`, and the Stage 2 races in `concurrency.test.ts` still pass |
| `npx playwright test` (production build on :3100, local Auth/DB) | **126/126 passed**: 14 new participation tests; the 112 earlier tests still pass |
| Start-time test against the old `now()` check (applied temporarily, then restored) | **fails** (joins committed after kickoff); passes with the fix |
| `npx vitest run --coverage` | `application/participation.ts` 100/100; `features/participation/actions.ts` 100/100; `participation-control.tsx` 97/96 (statements/branches) |
| `npm run test:db:coverage` | `data/game-repository.ts` 97/94; `data/game-dto.ts` 95/90 |
| `supabase gen types` diffed against the committed file | identical |
| `grep` of `.next/static` for the secret key's name, its value, `sb_secret_` and `sharp` | 0 / 0 / 0 / 0 |
| After the runs: test users (`bp-e2e-%`, `bp-test-%`, `bp-perf-%`), test games, avatar objects, leftover test triggers | 0 / 0 / 0 / 0 |
| `npm run db:seed` | 4 demo accounts, 11 games (unchanged) |
| Screenshots of open → joined → leave dialog at 1440 and 375 px (production build, temporary accounts, removed afterwards) | checked by eye; nothing overflows or overlaps |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–6 |

What the new database tests cover (real local services, students' own sessions; privileged SQL only to move start times, remove games, hold a lock or read rows):

- **Cross-view agreement after every successful join/leave** (58 checks in the final run, all agreeing):
  - committed rows and the returned result;
  - `get_game` count, roster ids, spots, status and viewer flag, plus the visitor view;
  - the `list_games` card;
  - every involved student's My Games projection.
- **Model check:** 60 scripted operations by 6 students on a 4-player game (fixed seed), compared with a reference model after every step. Every join, leave, FULL and organizer-leave refusal matches the model.
- **Final slot through the use case:** 25 students race for 1 spot. Exactly one `joined`, 24 `full` ("This game is full"), no overflow, all views agree. The Stage 2 races also still pass: 20 contenders × 3 rounds through the API, 20 parallel connections, and capacity edit vs joins × 3.
- **Duplicates:** 10 simultaneous joins by one student make one membership with exactly one `changed`; the same for 10 leaves. A retry after a lost response on a now-full game reports "already joined", not "full".
- **Join vs leave:** 5 rounds of a leave and a join on a full game, plus 10 joiners vs 2 leavers. Joins never outnumber freed spots, and every refusal is `FULL`.
- **Organizer:** counts once, their join is an unchanged success, they can't leave, and they fill a 2-player game with one other student.
- **Removal:** 5 joins waiting behind a removal all get "unavailable". In 10 joins racing a removal, what committed first holds, nothing leaks into My Games or discovery, and leaving is refused too.
- **Start time:** 4 joins and 1 leave that began before kickoff and waited for the lock past it are all `started`; the roster is unchanged. Started games leave My Games but stay readable with `status: past`.
- **Bypass attempts:**
  - naming another user (`p_user_id`) is not a callable signature (`PGRST202`);
  - leave removes only the caller's row, and a direct delete of someone else's row is refused (`42501`);
  - only `authenticated` can execute the RPCs, and the only table privilege any API role has on `participations` is the students' `SELECT`;
  - visitors get `signed_out`;
  - accounts that became unconfirmed or banned are `forbidden` with a still-valid token;
  - malformed and unknown ids are `unavailable`.
- **Message permission (D08):**
  - The organizer can read and post. An outsider can do neither.
  - Joining grants read and post, and leaving revokes both straight away.
  - After the start, members can read but not post. After removal, nobody can do either.
  - The helpers aren't executable by API roles, and messages stay default-deny.

Browser tests (production build):

- **Sprint 2 demo with separate accounts:**
  1. Register a new organizer and confirm from the local inbox; edit the profile (bio, sport and level).
  2. Create a game through the form.
  3. A second student finds it with a search plus the sport filter, views it and joins: notice, roster with "(you)", 2 / 4.
  4. Back to games: the card shows 2 of 4, and the organizer's reload shows the new player.
  5. The student leaves through the dialog: 1 / 4 for both accounts and in the committed rows.
- **Stale page states:**
  - A game filled after the page loaded → "This game is full", Full, not added.
  - Joined, then left, in another tab → the stale button gives unchanged successes.
  - A game started after load → "This game has started" (join refused; a member's leave refused, still listed).
  - A game removed after load → the unavailable view.
- **Accounts:** a visitor signs in from "Sign in to join" and returns to join. The organizer gets no join or leave control and sees "· Organizer (you)".
- **Requests:** a double click sends one Server Action request and adds one membership. A lost response (request delivered, connection reset) shows "Join not confirmed" while the membership exists, and joining again says "already on the player list".
- **Keyboard and axe:**
  - Join by keyboard; the notice gets focus.
  - Leave opens the dialog; Escape cancels and returns focus to Leave.
  - Tab → Leave game in the dialog confirms.
  - axe reports no critical or serious violations before joining, after joining, with the dialog open, or after leaving.
- **Layout:** no horizontal overflow at 375/768/1024/1440 px with a long title, notice and dialog.

### Sprint 2 demo script (local)

```bash
cd app
npm run db:start && npm run db:reset && npm run db:seed && npm run dev
```

1. Sign out. On `/register`, register a new `@cpp.edu` address. Open the confirmation in Mailpit (http://127.0.0.1:54324) and confirm, then fill in `/profile`.
2. On `/games/new`, create a game with capacity 3.
3. In a private window, sign in as `demo-student-b@cpp.edu` (password: `LOCAL_SEED_PASSWORD` in `.env.local`). Search for the title on `/games`, pick the sport chip, open the card, choose **Join this game**.
4. Sign in as `demo-student-c@cpp.edu` in a third window and join: the game is now Full (3 / 3). Back in the organizer's window the roster shows both.
5. As student B, choose **Leave game** and confirm: 2 / 3 everywhere.

### Service costs and usage (phase 08 asks for this)

Everything ran on the local Supabase stack in Docker and the local Node server, at no cost. No hosted Supabase project, Vercel deployment or email provider was used in this stage, so there is no hosted usage to report.

**Not verified:**
- 25 simultaneous *users* and the 2-second target (NFR-02 acceptance, phase 12); the races here test correctness, not latency.
- A hosted Supabase project or deployment; browsers other than Chromium; manual screen-reader passes.
- The CI workflow (nothing pushed).
- Join/leave without JavaScript. The controls are client buttons: without JavaScript, students see the details but can't join.
- The pages are covered by Playwright, which doesn't report coverage.

## Open issues

- **On phones the Join/Leave card is below the description and player list** (the Stage 6 layout puts the sidebar after the article). It works, but students have to scroll to find Join. Candidate for the Stage 9 responsive pass, e.g. a short Join bar near the top on small screens.
- **`update_game` uses `now()` for its start check**, the same lock-wait window fixed here for join/leave. Small (an edit would have to wait on the lock across kickoff); a one-line follow-up.
- **No notification when the organizer edits a game you joined** (out of scope; A06 "Updated" note only).
- **My Games page** is still a placeholder (Stage 8). Its agreement with join/leave is tested at the data level only.
- Carried over: no cancellation (A05); fast successive filter changes push several history entries; search is accent-sensitive; npm audit dev-tooling advisories.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running
npm run db:reset
npm run check
npm run test:db             # 224 tests incl. tests/db/participation.test.ts
npx playwright test         # 126 tests incl. e2e/participation.spec.ts
npm run db:seed && npm run dev   # then follow the Sprint 2 demo script above
```

## Next stage — Stage 8: My Games (phase 09)

Prerequisites are met:
- Join/leave are live and refresh every visited page after a definite outcome (`revalidatePath("/", "layout")`), so a My Games page will show committed membership on the next visit.
- The My Games data rule (own membership rows + active + future, hosted included through the organizer's membership) is tested against join/leave, removal and start-time races in `tests/db/participation.test.ts`.

Work:
- My Games use case and page (upcoming hosted and joined games, deduplicated, discovery order), replacing the placeholder.
- Switch `myGames()` in `tests/db/participation.test.ts` to the Stage 8 use case and re-run the agreement checks; cross-view tests between My Games, discovery and details (NFR-07).
