# Stage 12 Handoff — Reporting and moderation

Date: 2026-11-28 · Owner: `Gibson74` · Phase prompt: `implementation-prompts/11-reporting-and-moderation.md` · Branch: `feat/stage-12-moderation` (from `main` at `9420a64`) · Status: **in progress; waiting for local infrastructure validation**

## Completed work

- Added migration `app/supabase/migrations/20261128120000_reporting_moderation.sql`. It adds trusted `submit_report`, `list_reports` and `resolve_report` RPCs. Reporter identity, target visibility, administrator role, resolution actor/time, soft removal, repeated resolution and conflicting resolution are enforced on the database side.
- Added application/data adapters in `src/application/moderation.ts` and `src/data/moderation-repository.ts`.
- Added Server Actions in `src/features/moderation/actions.ts`.
- Added student report dialogs on active game details and participant message history.
- Updated message polling to reconcile the authoritative latest page and remove moderated messages from an already-open room.
- Replaced the administrator placeholder at `/admin/reports` with a protected pending queue and confirmation dialog for dismiss/remove actions.

### Files

- New: the moderation migration; `src/application/moderation.ts`; `src/data/moderation-repository.ts`; `src/features/moderation/actions.ts`; `src/features/moderation/report-dialog.tsx`; `src/features/moderation/moderation-queue.tsx`.
- Changed: `src/app/(app)/admin/reports/page.tsx`; `src/app/(app)/games/[id]/page.tsx`; `src/features/messages/message-room.tsx`; `docs/data-and-api-contracts.md`; `docs/requirements-traceability.md`; `docs/progress-checklist.md`; `docs/roadmap.md`; `app/supabase/README.md`.
- Migrations: not applied locally; Docker/Supabase was unavailable.

## Decisions and deviations

- Followed D09: trusted database provisioning remains `app_private.set_administrator`; no browser or signup metadata can grant the role.
- Followed the existing default-deny pattern for reports/evidence. No decision-log amendment was needed.
- The Stage 11 message RPC remains the student read boundary; the report RPC checks that boundary before accepting a message target.

## Validation

Executed 2026-11-28 on Windows, Node `v24.22.3`, repository branch above.

| Command (in `app/`) | Result |
|---|---|
| `npm run lint` | pass, zero warnings/errors |
| `npm run typecheck` | pass |
| `npm run check` | not run as a whole |
| `npm run test:db` | not run: Docker Desktop unavailable |
| `npx playwright test` | not run: Docker Desktop unavailable |
| `npm run db:reset` | blocked before migration execution: Supabase CLI could not connect to Docker and could not write its telemetry file |

**Not verified:** SQL migration application, RLS/RPC integration, moderation concurrency, seeded end-to-end reporting, Playwright accessibility/layout, and production build.

## Open issues

- Run `npm run db:reset`, regenerate types, add/execute database moderation coverage, then run `npm run test:db`.
- Add browser coverage for student game/message reports, administrator dismiss/remove confirmation, and removed-content visibility.
- Add and run browser coverage for live removal while a room is already open.

## How to review

With Docker running, from `app/`: run `npm run db:reset && npm run db:seed && npm run dev`. Sign in as a seeded student, open an active game or participant room, choose Report, and submit a reason. Sign in as `demo-admin-d@cpp.edu`, open `/admin/reports`, review the report, and confirm dismiss or remove.

## Next

Stage 13 prerequisites are not yet satisfied. First apply and test the migration locally, complete the moderation security/browser checks, and update this handoff to a validated status.
