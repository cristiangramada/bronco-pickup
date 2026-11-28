# Stage 11 Handoff — Game-room messaging

Date: 2026-11-27 · Owner: `jen-exe` · Phase prompt: `implementation-prompts/10-game-room-messaging.md` · Branch: `feat/stage-11-messaging` (from `main` at `22ef550`) · Status: **ready for review**

## Completed work

- Implemented `/games/[id]/room` for signed-in current participants, including organizer membership.
- Added persisted participant messaging with stable chronological ordering, cursor pagination, browser-generated retry-safe request IDs, plain-text rendering, pending/error/empty states, four-second polling and older-history loading.
- Kept `public.messages` default-deny to API roles; only the authenticated RPCs `list_game_messages` and `send_message` deliver or write messages.
- Added the member-only “Open game room” link to game details.
- Added database security and messaging integration coverage for participant exchange, idempotent retry, nonparticipant denial, leave revocation and post-start read-only history.

### Files

- New: `app/supabase/migrations/20261127120000_game_room_messages.sql`, `app/src/application/messages.ts`, `app/src/data/message-repository.ts`, `app/src/features/messages/actions.ts`, `app/src/features/messages/message-room.tsx`.
- Changed: `app/src/app/(app)/games/[id]/page.tsx`, `app/src/app/(app)/games/[id]/room/page.tsx`, `app/src/features/messages/`, `app/tests/db/games-security.test.ts`, `app/tests/db/game-rpcs.test.ts`, `app/e2e/messaging.spec.ts`, E2E cleanup, and the Stage 11 contract/progress/traceability documents.
- Migrations: Stage 11 migration was applied successfully by `npm.cmd run db:reset` on the owner's local Supabase Docker stack.

## Decisions and deviations

- No Realtime subscription was added. The room uses four-second polling of persisted reads, matching decision-log A08's preference for short polling over a more complex revocation path.
- The existing Server Action pattern is used instead of adding a separate API route. The RPCs remain the authorization boundary and never accept a user-supplied author.
- Message reporting is intentionally not included; it belongs to Stage 12 and will use the real reporting feature.

## Validation

Environment: Windows PowerShell, Node 24.22.3, local checkout. The application check below was run on 2026-11-27 before the database migration reset.

| Command (in `app/`) | Result |
|---|---|
| `npm.cmd run check` | Passed: lint, typecheck, 42 test files / 431 unit tests, production build. |
| `npm.cmd run test:db` | Passed: 16 test files / 240 database and adapter tests, including Stage 11 messaging, RLS, leave revocation and post-start behavior. Local Supabase migration reset completed first. |
| `npx.cmd playwright test` | Passed: 149 browser tests. |

**Not verified:** manual screen-reader review remains outside the automated checks. The local migration, generated types, application check, database suite and browser suite have passed.

## Open issues

- Commit and push the completed Stage 11 changes for review of the existing PR.

## How to review

From `app/`, with Docker Desktop and the local Supabase stack running:

```powershell
npm.cmd run db:reset
npm.cmd run db:types
npm.cmd run check
npm.cmd run test:db
npx playwright test
```

Sign in as two confirmed `@cpp.edu` students, create an upcoming game with the first account, join it with the second, open the room from the game details page, exchange messages, reload, and verify that a nonparticipant cannot see message bodies. Leave the game as the second account and verify room access is revoked.

## Next

Stage 11's implementation and required checks are complete and ready for owner review. After the PR is merged into `main`, Stage 12 (reporting and moderation) can add the real message-report flow.
