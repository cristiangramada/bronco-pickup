# Stage 5 Handoff — Game creation & editing

Date: 2026-11-06 · Phase prompts: `implementation-prompts/04-walking-skeleton.md`, `06-game-management.md` · Branch: `stage-05-games` (from `main` at `1283fa3`, which includes PR #4) · Status: **complete, approved by the owner (2026-11-06)**

Committed on `stage-05-games` and proposed to `main` through a pull request.

## Completed work

- **`/games/new` (FR-05)**, replacing the "not available yet" placeholder:
  - **Fields, in three sections:**
    - Game basics: title (1–120, characters-left count), sport (13 A07 sports), maximum players (2–30, includes the organizer), description (1–2000, line breaks kept).
    - When and where: campus date and start time, location, and a meeting-point notice ("not a reservation, no facility access").
    - Set expectations: skill level (Beginner/Intermediate/Advanced/All levels, A08) and atmosphere (Casual/Competitive) as radio cards.
  - **Defaults** (visible, editable): tomorrow (campus date) at 4:00 PM, 8 players, Intermediate, Casual. These follow the UI reference.
  - **A07 pairing:** the location list shows only the locations that offer the chosen sport. Changing to a sport the current location doesn't offer clears the location and says why.
  - **Campus time (D04):**
    - Date and time are always campus time, whatever the device's time zone. A preview shows the resulting start ("Starts Sat, Nov 7 at 4:00 PM PST").
    - A time that doesn't exist (spring forward) is refused.
    - For the repeated hour when clocks fall back, the form asks which one is meant (PDT or PST).
    - Past dates and times are refused in the browser and again by the database with its own clock.
- **`/games/[id]/edit` (FR-06):**
  - **Who gets the form:** only the organizer, and only before the start. Other students see "Only the organizer can edit this game", a started game shows "This game has already started", and neither gets a form. Visitors are sent to sign in (Stage 3 guard).
  - **Prefill:** every field, in campus time. The PDT/PST choice is restored for a game in the repeated hour.
  - **Capacity:** the minimum is the current attendance, checked in the browser and again by `update_game` under the game lock.
  - **Stale forms:** the save carries the version token.
    - On a conflict, the form keeps the edits, lists what is saved now and differs, and offers "Load the latest details" or "Save my edits over them". Nothing is overwritten without that choice.
    - A save that changes nothing says "Nothing changed" and stays on the page.
  - **Cancel vs cancellation:** the form's link is "Discard changes", with a note that it doesn't call off the game (games can't be cancelled, A05).
- **Saving and confirmation:**
  - **Confirmation after commit only:** the form navigates to the game's page with "Game published" / "Changes saved" only after the action returns the committed game. The note appears only for the organizer.
  - **Failures keep the input** and focus the error summary. A field's error disappears as soon as it is edited and is checked again on the next submit.
  - **No duplicate games:**
    - Each create page gets one request id (UUID).
    - A double click, a duplicated request or a lost response reuses it, so `create_game` returns the same game.
    - A lost response shows "We couldn't confirm whether your game was published… it won't be published twice"; publishing again opens the saved game.
    - If the same form already published a game with different details (for example Back after publishing, then edits), the student is told so and gets a fresh id. Publishing again is then a deliberate second game.
- **`/games/[id]` basic details (phase 04 "read back through its stable URL"):**
  - Saved values in campus time, sport/skill/atmosphere, status, availability (count, capacity, spots left), description, and the meeting-point notice.
  - The A06 "Updated <campus time>" note.
  - Organizer and players for signed-in students only; visitors see counts and a sign-in prompt (A03).
  - Edit link for the organizer before the start.
  - Missing, removed and malformed ids share one "This game isn't available" view.
  - Join/leave is labelled as Stage 7. The full FR-07 page is Stage 6.
- **Discover page:** the notice now says games aren't listed yet (Stage 6) but created games are saved and open on their own page.
- **Layers:**
  - `src/domain/campus-local-time.ts`: campus wall time ⇄ UTC, DST gap/repeat, calendar helpers (mirrors `app_private.campus_local_to_utc`).
  - `src/domain/game-rules.ts`: `parseGameForm` (all field rules, messages aligned with the database), `GameInput` (moved here; `application/ports.ts` re-exports it), wire-to-form field-name mapping.
  - `src/application/games.ts`: `createGame`, `updateGame`, `loadGameForEdit`, `gameToFormValues`.
  - `src/data/game-repository.ts`: field errors from `create_game`/`update_game` are mapped to form field names.
  - `src/features/games/`: Server Actions, the shared create/edit form, not-found/error views, shared wording.

### Database

No migration. `create_game`, `update_game` and `get_game` (Stage 2) already provided atomic creation, idempotency, ownership, version and attendance checks, and they are used unchanged. `supabase gen types` output is unchanged.

### Files

New:
- `src/domain/campus-local-time.ts`, `game-rules.ts` (+ tests)
- `src/application/games.ts` (+ test)
- `src/features/games/actions.ts`, `game-form.tsx` (+ test), `game-unavailable.tsx`, `copy.ts`
- `tests/db/game-management.test.ts`, `e2e/games.spec.ts`

Changed:
- `src/app/(app)/games/new/page.tsx`, `games/[id]/edit/page.tsx`, `games/[id]/page.tsx` (placeholders → real pages); `games/page.tsx` (notice wording).
- `src/application/ports.ts` (`GameInput` re-exported from the domain), `src/data/game-repository.ts` (field-name mapping).
- `tests/db/game-rpcs.test.ts` (three assertions now expect the form field names), `e2e/shell.spec.ts` (the unknown-game placeholder test now expects "This game isn't available").
- `app/README.md`; dated amendments in `docs/data-and-api-contracts.md` and `docs/requirements-traceability.md`.

## Decisions and deviations

- **Server Actions instead of `POST /api/games` and `PATCH /api/games/[id]`**, as in Stages 3–4 (same-origin CSRF protection). Recorded in the contracts amendment.
- **A basic `/games/[id]` page is delivered now**, because phase 04 requires reading the saved game back through its stable URL and phase 06 requires navigating to saved details. Stage 6 completes FR-07 (and discovery); Stage 7 adds join/leave.
- **The success navigation happens in the browser** (`router.push`) after the action returns the committed game, instead of a server-side `redirect()`. It lets the form catch network failures and show the safe-retry message instead of an error page. Like `/profile`, the form doesn't save before hydration (it uses `method="post"`, so nothing typed reaches a URL).
- **Conflict resolution offers "Save my edits over them".** The prompt asks to prevent *silent* overwrites; this one is explicit, shows what will be replaced, and uses the latest version token. Only the organizer can edit, so conflicts come from their own other tab or device.
- **The A07 mismatch message is on the location field** in the app (the form filters locations by sport); the database reports it on `sport`. Both refuse the save.
- **Defaults** (tomorrow 4:00 PM, 8 players, Intermediate, Casual) come from the UI reference. Sport, location, title and description have no default.
- **No date limit far in the future** was added; none is specified.
- The phase prompts name the handoffs `phase-04.md`/`phase-06.md`; per your instructions this is `stage-05.md`.

## Validation (actually executed, 2026-11-06, Windows 11, Node 24, Docker, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **280/280 unit tests** (24 files), build of all routes plus proxy |
| `npm run db:reset` then `npm run test:db` | **170/170** (13 DB files + 3 adapter-mapping files); 13 new in `game-management.test.ts` |
| `npx playwright test` (production build on :3100, local Auth/DB) | **99/99 passed**: 13 new game tests; 86 auth/profile/shell/axe/responsive |
| `npx vitest run --coverage` | `application/games.ts` 100% statements / 94% branches; `domain/game-rules.ts` 100/99; `domain/campus-local-time.ts` 100/100; `features/games/game-form.tsx` 87/83 |
| `npm run test:db:coverage` | `game-repository.ts` 92/87; `game-dto.ts` 95/90 |
| `grep` of `.next/static` for the secret key's name, its value, `sb_secret_` and `sharp` | 0 / 0 / 0 / 0 |
| After the runs: test users (`bp-e2e-%`, `bp-test-%`), avatar objects, leftover test triggers | 0 / 0 / 0 |
| `supabase gen types` diffed against the committed file | identical |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–4 |

What the new tests cover (real local services; only the use-case and form unit tests use fakes):

- **Create, end to end:**
  - Every field is saved and read back: in the database row, after a refresh, in a new session of another student, and for a visitor (counts only, no names, A03).
  - Exactly one organizer membership; the confirmation appears only on the first view after saving.
  - Every successful creation in the DB suite has exactly one organizer membership (checked after the suite).
- **Invalid input:** blank title, missing sport/location, capacity 31, a past date → field errors, focused summary, typed values kept, nothing saved, axe clean in the error state. Unit tests cover every field rule and limit (title 120, description 2000 with CRLF, capacity bounds 2/30 and fractions, vocabulary, A07 pairing, malformed dates/times, past/future at the minute boundary).
- **No duplicates:** a request duplicated in flight (sent to the server twice) and a lost response followed by a retry both leave exactly one game. DB tests: two simultaneous creates with one id return the same game; reusing the id with other details is `IDEMPOTENCY_CONFLICT` with a fresh id.
- **Rollback:** a forced failure on the organizer-membership insert (test-only trigger, removed afterwards) leaves no game and no orphan membership.
- **Time (D04):** the fall-back hour needs an explicit PDT/PST choice and stores the right UTC instant (browser and DB); spring-forward gaps are refused; edit prefill round-trips the offset; display is in campus time. The database refuses a start in the current minute even when the app's check is skipped; a start five minutes ahead is accepted.
- **Edit:**
  - The organizer changes every field; another student's new session sees the values and the "Updated" note.
  - Unchanged saves write nothing.
  - Other students and administrators get `FORBIDDEN`; visitors' RPC calls and direct table updates (even the organizer's) are refused; the row is unchanged. Other students get no form in the UI.
  - Capacity below attendance (players who joined after the form was opened) is refused by the server and changes nothing; exactly the attendance is accepted and the game becomes full.
  - Started and removed games can't be edited (`STARTED`, `NOT_FOUND`); the UI shows no form and no Edit link.
  - Spoofed `organizer_id`, `status`, `id` or `created_at` keys are refused as unknown fields.
- **Stale versions:** two tabs: the second save gets the conflict, keeps its edits, lists the saved title, and "Load the latest details" then a deliberate save succeeds. DB: of two simultaneous saves with one version, exactly one wins; the loser gets the latest values and can overwrite only with the new version. The Stage 2 capacity-edit vs join race still passes.
- **Accessibility and layout:** axe (no critical/serious) on create (normal and error), edit and details; a game is created with the keyboard alone (Tab, typing in selects, arrow keys in radio groups, Enter); no horizontal overflow at 375/768/1024/1440 with long names and titles. Visually checked at 1440 and 375 (screenshots, not committed).

**Not verified:**
- A hosted Supabase project or deployment.
- Browsers other than Chromium; manual screen-reader passes.
- The CI workflow (no CI run on this branch).
- Coverage of the Server Actions and pages (Playwright exercises them but doesn't report coverage).

## Open issues

- **Discovery can't list games yet** (Stage 6), and there is no My Games page (Stage 8). A student finds a created game through its link or browser history. The details page says so implicitly; the Discover notice says so explicitly.
- **Network failure on edit:** if the save went through but the response was lost, retrying gives a version conflict; the form then says the saved details already match the edits. It works, but the wording could be friendlier.
- **No cancellation** (A05, known gap): an organizer can only edit the details. Must stay in the implemented-versus-pending checklist.
- **Test helper note:** with Cache Components, Next keeps the previous page mounted but hidden after a client navigation, so "no form on this page" checks use role queries (`getByRole("main")`), which skip hidden content.
- npm audit dev-tooling advisories, carried over.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running
npm run db:reset
npm run check
npm run test:db             # 170 tests incl. tests/db/game-management.test.ts
npx playwright test         # 99 tests incl. e2e/games.spec.ts
npm run db:seed && npm run dev   # sign in as a demo student, open http://localhost:3000/games/new
```

## Next stage — Stage 6: Discovery, filters, details (phase 07)

Prerequisites are met:
- Games can be created and edited through the UI; `get_game` details and the basic `/games/[id]` page exist.
- `GameCard` (Stage 1) and campus-time helpers, including campus-date boundaries (`campusToday`, `addCalendarDays`).

Work:
- Public `/games` listing of upcoming active games with search (title/sport/location) and the six FR-04 filters, cursor paging and campus-midnight date boundaries (D04).
- Complete the details page against the UI reference (FR-07), keeping A03 for visitors.
- Tests: filter combinations, paging stability, removed/past games excluded, visitor projection, axe and responsive checks.
