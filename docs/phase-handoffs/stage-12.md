# Stage 12 Handoff — Reporting and moderation

Date: 2026-11-28 · Owner: `Gibson74` (validation, fixes and tests: `cristiangramada`, at the owner's request) · Phase prompt: `implementation-prompts/11-reporting-and-moderation.md` · Branch: `feat/stage-12-moderation` (from `main` at `9420a64`, `main` merged in at `9004027`) · Status: **merged via PR #21**

## Completed work

FR-12: signed-in students report games and messages; administrators review reports and dismiss them or remove the content.

- **Database:** migration `app/supabase/migrations/20261128120000_reporting_moderation.sql` adds three `security definer` RPCs with an empty `search_path`, executable by `authenticated` only:
  - `submit_report(p_target_type, p_target_id, p_reason)`: takes the reporter from the session; accepts active games and messages the student can currently read; reason 1–1000 characters after trimming; one report per student and target (a repeat returns the same id).
  - `list_reports(p_status, p_limit)`: administrators only; `pending`, `resolved` or `all`, newest first, at most 100 per call, with the game or message evidence.
  - `resolve_report(p_report_id, p_action)`: administrators only; `dismiss` or `remove`; locks the report and the game; `remove` soft-removes the game or message and records who and when; repeating the same action returns `unchanged`; the opposite action on a resolved report returns `VERSION_CONFLICT`.
  - The `reports` table stays default-deny to every API role.
- **App:** use-case types in `src/application/moderation.ts`, the adapter in `src/data/moderation-repository.ts`, Server Actions `submitReportAction` and `resolveReportAction` in `src/features/moderation/actions.ts`.
- **UI:** a Report button and dialog on active game details and on each message in the game room (`src/features/moderation/report-dialog.tsx`); `/admin/reports` shows the pending queue with a review dialog for dismiss or remove (`src/features/moderation/moderation-queue.tsx`).
- **Room polling** now replaces the latest page instead of only adding to it, so a removed message disappears from an already-open room (the Stage 11 open issue).

### Files

- New: the migration; `src/application/moderation.ts`; `src/data/moderation-repository.ts`; `src/features/moderation/actions.ts`, `report-dialog.tsx`, `moderation-queue.tsx`; `app/tests/db/moderation.test.ts`; `app/e2e/moderation.spec.ts`.
- Changed: `src/app/(app)/admin/reports/page.tsx`; `src/app/(app)/games/[id]/page.tsx`; `src/features/messages/message-room.tsx`; `src/data/database.types.ts` (regenerated); `app/e2e/auth.spec.ts` (admin page heading check); `app/e2e/support/local-stack.ts` (test cleanup deletes run-owned reports first); `app/supabase/README.md`; `docs/data-and-api-contracts.md`; `docs/requirements-traceability.md`; `docs/progress-checklist.md`; `docs/roadmap.md`.
- Migrations: applied to the local stack (`npm run db:reset`) and by CI; applied to staging `bronco-pickup-staging` on 2026-11-28 after the merge (`npx supabase db push --remote`; 14/14 migrations match).

## Decisions and deviations

- D09 unchanged: administrators are made only with `app_private.set_administrator`; no browser path or sign-up data grants the role.
- Reports and evidence stay default-deny; the RPCs are the only path. No decision-log entry was needed.
- **Fixes made during validation** (the first version had never been run against a database):
  - Every report submission failed (`42P10`: the `on conflict` clauses didn't name the partial unique indexes' `where` condition). Both inserts now repeat the index condition.
  - `list_reports` applied its limit after aggregating, so it ignored the page size. The limit now applies to the report rows.
  - `database.types.ts` wasn't regenerated, which failed CI's "Generated types match migrations" step and skipped every database and browser test there.
  - The admin page had no page heading (`h1`); it now uses `PageHeader` like the other pages, which the existing role test expects.
  - Browser-test cleanup didn't delete reports, which reference users, games and messages with `on delete restrict`.

## Validation

Run 2026-11-28 on Windows 11, Node v24.18.0, Docker Desktop 29.9.3 with the local Supabase stack (Postgres 17), from a fresh `npm run db:reset` with all 14 migrations.

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | lint clean, typecheck clean, 431/431 unit tests (42 files), production build OK |
| `npm run db:reset` + `npx supabase gen types typescript --local --schema public \| diff - src/data/database.types.ts` | all 14 migrations apply; no difference |
| `npm run test:db` | 247/247 passed (17 files) |
| `npx playwright test` | 151/151 passed |
| `npx playwright test e2e/moderation.spec.ts --repeat-each=3` | 6/6 passed |
| CI on PR #21 (commit `7472bf7`) | `app` and `integration` passed: types match, all database test files, 151/151 browser tests |

On staging after the merge (2026-11-28): the Vercel deploy of `da64b16` completed; `/api/health/ready` reported `ready`; a visitor calling `submit_report`, `list_reports` or `resolve_report`, or reading `reports`, is refused (permission denied). Reported by the owner (`cristiangramada`): after being made a staging administrator, they reported a teammate's message in a game room, saw it on `/admin/reports`, reviewed it and removed it.

New tests:

- Database (`tests/db/moderation.test.ts`, 7): one report per student and target with the reporter from the session; refused for unreadable messages, unknown and removed targets, empty and over-long reasons; refused to visitors; list and resolve refused to non-administrators; the queue carries evidence and honours the page size; removing a message hides it from the room, records the administrator, repeats safely and conflicts with a later dismiss; removing a game takes it out of details while dismissing leaves content.
- Browser (`e2e/moderation.spec.ts`, 2): a player reports a message, an administrator removes it from `/admin/reports`, and it disappears from the player's open room without a reload; a student opening `/admin/reports` gets "You don't have access" and no queue.

**Not verified:**

- Reporting a whole game from the details page in the browser (the database side is tested); the dismiss button in the browser.
- Two administrators resolving the same report at the same moment (the row lock and the conflict response are in the code; only the sequential conflict is tested).
- Axe, responsive and keyboard checks of the report dialog and the admin queue (Stage 13, NFR-01/NFR-05); messaging and moderation coverage figures (NFR-10).
- On staging, only the message report → review → remove flow was tried (below); game reports and dismiss weren't.

## Open issues

- The Report button also shows on a student's own messages.
- Calls still use `as never` casts although the generated types now include the three RPCs (same pattern as Stage 11).
- The admin queue shows only pending reports; resolved ones are listed by `list_reports('resolved')` but have no screen.

## How to review

From `app/` with Docker running: `npm run db:reset`, `npm run db:seed`, `npm run dev`. Sign in as `demo-student-b@cpp.edu` (password: `LOCAL_SEED_PASSWORD` in `app/.env.local`), open a game B has joined, choose "Open game room", and report a message. Sign in as `demo-admin-d@cpp.edu` in another browser, open `/admin/reports`, choose "Review", then "Remove content". B's open room drops the message within a few seconds.

## Next

- Done after merge: the migration is on staging, the deploy wasn't blocked, and staging has an administrator. More administrators: `select app_private.set_administrator('<address>@cpp.edu', true);` in the staging SQL editor.
- Stage 13 (final acceptance) can start.
