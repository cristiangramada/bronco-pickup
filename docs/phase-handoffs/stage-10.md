# Stage 10 Handoff — Remove atmosphere

Date: 2026-11-24 · Owner: `jen-exe` (review fixes: `cristiangramada`) · Phase prompt: none (team decision; see `docs/decision-log.md` A13) · Branch: `feat/stage-10-remove-atmosphere` (from `main` at `63e3865`) · Status: **merged via PR #17**

## Completed work

Games no longer have an atmosphere field (team decision 2026-11-08, recorded as decision-log A13).

- **Database:** new migration `app/supabase/migrations/20261123100000_remove_atmosphere.sql`. It drops `public.games.atmosphere` and its `games_atmosphere_valid` check, and rewrites every function that used the column: the `app_private.games_before_update` trigger, `app_private.parse_game_input`, `app_private.game_detail`, `public.create_game`, `public.update_game`, `public.list_games` and `public.list_my_games`. `list_games` loses its `p_atmosphere` argument (10 arguments now); it is dropped and recreated with the same grants (`anon`, `authenticated`). No earlier migration was edited.
- **Create/edit form (`/games/new`, `/games/[id]/edit`):** the Atmosphere choice, its validation and its conflict-diff label are gone (`app/src/features/games/game-form.tsx`, `app/src/domain/game-rules.ts`).
- **Discovery (`/games`):** the Atmosphere filter and the `atmosphere` URL parameter are gone; five filters remain (sport, campus date, location, skill level, open spots). `app/src/domain/discovery-rules.ts`, `app/src/features/discovery/discovery-filters.tsx`, `app/src/data/discovery-repository.ts`.
- **Cards and details:** no atmosphere badge on game cards (`app/src/components/games/game-card.tsx`) and no Atmosphere row or badge on `/games/[id]`.
- **Data shapes:** `atmosphere` removed from `GameSummary`, `GameDetail`, `GameInput`, `GameFormValues`, the RPC row schemas in `app/src/data/` and the vocabulary (`ATMOSPHERES`, `isAtmosphere`, `atmosphereLabel`). `app/src/data/database.types.ts` regenerated.
- **Fixtures:** demo seed (`app/scripts/seed-local.mjs`), discovery baseline script, preview sample games, and the unit, database and browser tests.

### Files

- New: `app/supabase/migrations/20261123100000_remove_atmosphere.sql`; this handoff.
- Changed: 26 files under `app/src/` (including `database.types.ts`), 5 browser specs in `app/e2e/`, 7 files in `app/tests/db/`, 2 scripts in `app/scripts/`; `README.md`, `app/README.md`; `docs/data-and-api-contracts.md`, `docs/decision-log.md`, `docs/implemented-vs-pending.md`, `docs/progress-checklist.md`, `docs/requirements-traceability.md`, `docs/roadmap.md`.
- Migrations: applied to the local stack (`npm run db:reset`) and by CI. No hosted project exists yet.

## Decisions and deviations

- **Decision-log A13** records the removal. `functional-requirements.md` still lists atmosphere under FR-04/FR-05; it is read-only, so A13 is the record that the final project drops it.
- **Contracts:** `docs/data-and-api-contracts.md` drops atmosphere from the games table, create input, `GET /api/games`, card fields and the `list_games` signature, plus a dated Stage 10 amendment.
- **Migration style:** instead of restating each function in full, the migration reads the current definition with `pg_get_functiondef` and edits it with text replacements. Checked against the local database after reset:
  - no function reads `games.atmosphere`, and the column is gone;
  - `list_games` keeps two dead checks that the replacement turned into `if null is not null …` and `and (null is null or null = null)`; both are no-ops;
  - `parse_game_input` keeps an `atmosphere` output slot (always null), and one replacement did not match, so its `normalized` JSON (hashed for create idempotency) still includes `"atmosphere": null`. That is the same for every request, so idempotency still works.
- The Stage 10 work was done by Jennifer instead of Garrison (the roadmap's original owner); the roadmap now lists her.

## Validation

Run 2026-11-24 on Windows 11, Node v24.18.0, Docker Desktop 29.9.3 with the local Supabase stack (Supabase CLI 3.0.0, Postgres 17), on commit `8db8dca`. The same commit also passed CI (workflow `CI`, jobs `app` and `integration`).

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | lint clean (0 warnings), typecheck clean, 431/431 unit tests (42 files), production build OK |
| `npm run db:reset` | all 12 migrations applied, including `20261123100000_remove_atmosphere.sql` |
| `npx supabase gen types typescript --local --schema public \| diff - src/data/database.types.ts` | no difference |
| `npm run test:db` | 237/237 passed (16 files) |
| `npx playwright test` | 145/145 passed |

Unit tests went from 432 to 431: the vocabulary test for atmosphere values was removed with the field.

**Not verified:** the migration on a database that already holds games with atmosphere values other than seed data (no hosted database exists yet; Stage 14a will apply it from scratch). Real browsers other than Playwright's Chromium (Stage 13).

## Open issues

- Optional clean-up: restate `list_games` and `parse_game_input` in full in a later migration to remove the dead atmosphere leftovers described above. Not needed for correctness.
- Earlier handoffs, `acceptance-report.md` and the Assignment 2 package still mention six filters and atmosphere; they are historical records of the initial release and were left as they were.

## How to review

From `app/` with Docker running: `npm run db:reset`, `npm run db:seed`, `npm run dev`. Sign in with a demo account and check that `/games/new`, `/games` (filters panel), `/games/[id]` and `/my-games` show no atmosphere field, filter or badge, and that `/games?atmosphere=casual` is ignored (the parameter is no longer read).

## Next

Stage 11 (game-room messaging, `implementation-prompts/10-game-room-messaging.md`) can start from `main` once this is merged. It should build on the five-filter discovery and the atmosphere-free game DTOs.
