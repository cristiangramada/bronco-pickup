# Stage 10 Handoff — remove the atmosphere field

Date: 2026-11-23 · Owner: `workspace assistant` · Phase prompt: `none` · Branch: `none (source ZIP; no Git metadata)` · Status: **in progress**

## Completed work

The Stage 9 team decision to remove atmosphere is implemented across the active application contract:

- Removed atmosphere from the game form, domain validation, discovery URL/filter state, cards, details, My Games projection, DTOs, seed data and test fixtures.
- Added `app/supabase/migrations/20261123100000_remove_atmosphere.sql`. It drops `public.games.atmosphere` and its constraint and updates dependent database functions without editing historical migrations. The `list_games` RPC now uses the active 10-parameter contract without atmosphere.
- Updated the README, active API contract amendment, decision log, implemented-vs-pending checklist, roadmap, progress checklist and traceability record.

### Files

- New: `app/supabase/migrations/20261123100000_remove_atmosphere.sql`; this handoff.
- Changed: active files under `app/src/`, `app/e2e/`, `app/tests/db/`, `app/scripts/`, plus `app/src/data/database.types.ts` and the Stage 10 documentation listed above.
- Migrations: not applied; no Docker/Supabase instance was available in this workspace.

## Decisions and deviations

The Stage 10 amendment in `docs/decision-log.md` records the approved removal. Historical requirement and earlier stage documents were left intact where they serve as historical records; current contracts and traceability now explicitly supersede those old atmosphere references.

## Validation

Environment: Windows, Node `v24.22.3`, 2026-11-23. The ZIP did not include `node_modules`; Docker was not installed. A dependency install was attempted with the package manager available in the environment, but registry requests failed with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`.

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | Not run: `npm` was unavailable and dependencies were not installed. |
| `npm run test:db` | Not run: Docker/Supabase unavailable. |
| `npx playwright test` | Not run: dependencies, browser install and production build unavailable. |

**Not verified:** TypeScript compilation, lint, unit tests, database migration/reset, database integration tests, production build and Playwright tests. Static search verified that active source, e2e, database tests and scripts no longer reference atmosphere; historical migrations retain their original definitions by design.

## Open issues

- Install Node dependencies in a normal networked developer environment, start Docker Desktop, apply/reset the local Supabase stack and run the full check suite.
- Confirm the dynamic function-rewrite migration on a fresh reset and, if desired, simplify `list_games` to a new five-filter signature in a later compatibility-conscious migration.
- The extracted ZIP has no Git metadata, so the changes still need to be copied into a Git checkout and committed on the team branch.

## How to review

From a Git checkout, copy this workspace's changed files, then from `app/` run `npm ci`, `npm run db:start`, `npm run env:local`, `npm run db:reset`, `npm run db:seed`, `npm run check`, `npm run test:db`, and the Playwright setup/run commands from `README.md`. Review `/games/new`, `/games`, `/games/[id]` and `/my-games`; none should show an atmosphere field or filter.

## Next

Stage 10 is not ready to mark complete until the migration and full checks pass on the local stack. Once verified, update this handoff and the roadmap/progress status, then proceed to Stage 11 messaging.
