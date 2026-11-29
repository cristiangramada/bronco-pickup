# Stage 11 Handoff — Game-room messaging

Date: 2026-11-28 · Owner: `jen-exe` (review fixes and docs: `cristiangramada`) · Phase prompt: `implementation-prompts/10-game-room-messaging.md` · Branch: `feat/stage-11-messaging` (from `main` at `22ef550`) · Status: **merged via PR #19**

## Completed work

FR-10: current participants of a game, including its organizer, can read and send messages in a private game room.

- **Route:** `/games/[id]/room`, a signed-in, server-rendered page. Nonparticipants and players who left get "Participants only"; removed or missing games get "Game unavailable". Game details show an "Open game room" button to members only.
- **Database:** migration `app/supabase/migrations/20261127120000_game_room_messages.sql` adds two `security definer` RPCs with an empty `search_path`, executable by `authenticated` only:
  - `list_game_messages(p_game_id, p_before_created_at, p_before_id, p_limit)`: newest page first, displayed in `(created_at, id)` order, with an older-page cursor. Page size default 30, maximum 100. Removed messages are left out.
  - `send_message(p_game_id, p_body, p_request_id)`: trims and checks 1–2000 characters, takes the author from the session, locks the game, checks membership and that the game hasn't started, and returns the existing message for a repeated `(author_id, request_id)`.
  - The `messages` table stays default-deny to every API role, so students can't read or write it directly; the RPCs are the only path. The `app_private.can_read_game_messages` / `can_post_game_message` helpers stay internal.
- **App:** use-case types in `app/src/application/messages.ts`, the data adapter in `app/src/data/message-repository.ts`, Server Actions `sendGameMessageAction`, `loadLatestMessagesAction` and `loadOlderMessagesAction` in `app/src/features/messages/actions.ts`, and the room UI in `app/src/features/messages/message-room.tsx`.
- **Room behavior:** plain-text messages (no HTML), empty state, "Load older messages", pending send, error notice with retry, a 2000-character counter, campus-time timestamps, and polling for new messages every 4 seconds while the room is open. The browser creates one request ID per message and reuses it on retry, so a resend after a lost response can't post twice. Posting closes when the game starts; history stays readable.

### Files

- New: the migration above; `app/src/application/messages.ts`, `app/src/data/message-repository.ts`, `app/src/features/messages/actions.ts`, `app/src/features/messages/message-room.tsx`; `app/e2e/messaging.spec.ts`; this handoff.
- Changed: `app/src/app/(app)/games/[id]/page.tsx` (room button), `app/src/app/(app)/games/[id]/room/page.tsx` (placeholder replaced), `app/src/data/database.types.ts` (regenerated), `app/e2e/support/local-stack.ts` (test cleanup deletes run-owned messages), `app/tests/db/game-rpcs.test.ts`, `games-security.test.ts`, `participation.test.ts`, `reference-data.test.ts`; `docs/data-and-api-contracts.md`, `docs/implemented-vs-pending.md`, `docs/progress-checklist.md`, `docs/requirements-traceability.md`, `docs/roadmap.md`.
- Migrations: applied to the local stack (`npm run db:reset`) and by CI. No hosted project exists yet.

## Decisions and deviations

- **Polling instead of Realtime,** as decision-log D08 prefers: persisted reads stay authoritative and leaving revokes access on the next request. No Realtime subscription was added.
- **Server Actions instead of `GET/POST /api/games/[id]/messages`,** like the earlier stages: same-origin POSTs protect the cookie session, and the RPCs remain the authorization boundary.
- **No message-report button yet:** it belongs to Stage 12 and must call the real reporting feature.
- **Review fix:** the first version granted students direct `select`/`insert` on `messages` with RLS policies. A participant could then skip `send_message` and insert a message with a chosen id and timestamp (tested on the local stack: a message dated 2099 appeared in the room). The grants and policies were removed and the default-deny tests restored; the same attempt is now refused with "permission denied for table messages".

## Validation

Run 2026-11-28 on Windows 11, Node v24.18.0, Docker Desktop 29.9.3 with the local Supabase stack (Postgres 17), on commit `36a95ec`. The same commit passed CI (jobs `app` and `integration`).

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | lint clean, typecheck clean, 431/431 unit tests (42 files), production build OK |
| `npm run db:reset` + `npx supabase gen types typescript --local --schema public \| diff - src/data/database.types.ts` | all 13 migrations apply; no difference |
| `npm run test:db` | 240/240 passed (16 files) |
| `npx playwright test` | 149/149 passed |
| `npx playwright test e2e/messaging.spec.ts --repeat-each=3` | 12/12 passed |
| Direct `insert`/`select` on `public.messages` as a participant (psql, rolled back) | refused: permission denied; `send_message` and `list_game_messages` still work |

New tests: three database tests in `game-rpcs.test.ts` (two-player exchange with idempotent retry; nonparticipant and departed-player denial; read-only history after the start) and four browser tests in `messaging.spec.ts` (two players exchanging messages with polling; leaving removes access; older history; a refused send retried once).

**Not verified:**

- No test yet for: a removed message disappearing from the room, text that looks like HTML being shown as plain text, a removed game's room, or the full three-account workflow with messaging (NFR-08). The code handles each (plain-text rendering, `removed_at` filter, active-game check).
- The browser retry test retries after a refused send; it doesn't simulate a lost response after a successful save. The request-ID reuse that prevents that duplicate is in the code and the database test covers the RPC side.
- No messaging coverage figures (NFR-10), axe/responsive check of the room (NFR-01/NFR-05) or manual screen-reader pass; these are Stage 13 acceptance work.

## Open issues

- **For Stage 12:** polling only adds or updates messages. A message removed by moderation stays on screen for players who already have the room open, until they reload. Stage 12 should make polling drop removed messages.
- If a send fails and the student edits the text before retrying, the same request ID is reused. If the first attempt had actually saved, the edited text is not sent (the saved message is returned instead). Resetting the request ID when the text changes would fix it.
- The message adapter calls the RPCs with `as never` casts and doesn't validate the returned JSON with zod, unlike the other adapters.
- A failed "Load older messages" shows the same "Message not sent" notice as a failed send.

## How to review

From `app/` with Docker running: `npm run db:reset`, `npm run db:seed`, `npm run dev`. Sign in as `demo-organizer-a@cpp.edu` in one browser and `demo-student-b@cpp.edu` in another (password: `LOCAL_SEED_PASSWORD` in `app/.env.local`). Open a game both are in, choose "Open game room", and send messages both ways: each appears for the other within a few seconds without reloading. Then sign in as a student who isn't in the game and open the same room URL: it says "Participants only" and shows no messages.

## Next

Stage 12 (reporting and moderation, `implementation-prompts/11-reporting-and-moderation.md`, Garrison) can start from `main`. It adds the message-report button, administrator removal, and the polling clean-up above.
