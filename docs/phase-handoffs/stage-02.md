# Stage 2 Handoff — Database & security

Date: 2026-11-05 · Phase prompt: `implementation-prompts/02-database-and-security.md` · Status: **complete, awaiting approval for Stage 3**

Built on decision-log amendments A01–A08. Nothing is committed; all changes are in the working tree.

## Completed work

- **Local Supabase** with the Supabase CLI 3.0.0 as a devDependency.
  - `app/supabase/config.toml`:
    - `project_id = "bronco-pickup"` and `auto_expose_new_tables = false`.
    - Email confirmation on (A01) and minimum password length 8 (A02).
    - Before-user-created hook enabled.
    - Realtime, edge runtime, analytics, vector and S3 turned off.
    - Auth rate limits raised for local tests only.
  - Target environment: local Docker stack (PostgreSQL 17.11, GoTrue v2.197.0, PostgREST v16.5, Storage v1.88.0). No hosted project was touched.
- **Migrations** in `app/supabase/migrations/`. They apply from empty with `npm run db:reset`.
  1. `…0100_reference_data`
     - `app_private` schema.
     - `sports` (13), `locations` (4) and `location_sports` (18 rows), exactly the A07 table.
  2. `…0200_core_tables`
     - `profiles`, `games`, `participations`, `messages` and `reports`, with every D06/A08 length and value check, FKs, uniqueness and indexes.
     - Report target integrity: exactly one typed FK, plus partial unique indexes per reporter/target.
     - Integrity triggers:
       - A capacity/lifecycle guard and the game-row lock on every participation insert.
       - Memberships are immutable, and the organizer can't be removed.
       - Organizer membership is required at commit (deferred constraint trigger).
       - Immutable game identity columns, and no capacity below attendance.
       - `updated_at` moves only when an editable field changes (A06).
       - Profile normalization/validation and the role guard.
  3. `…0300_auth_integration`
     - `cpp.edu` eligibility at two layers: the Auth hook (readable 403) and an `auth.users` trigger backstop on insert/email change.
     - Idempotent profile bootstrap trigger. It never reads role from metadata.
     - `is_eligible_student()` / `is_administrator()` SECURITY DEFINER helpers, with no recursive RLS.
     - `ensure_profile()` RPC for D07 retry.
     - Owner-only `app_private.set_administrator()`.
  4. `…0400_rls_and_grants`
     - Revokes Supabase's default grants (current and future, including `service_role`).
     - RLS on all 8 tables, with column-level grants:
       - Visitors can't read `games.organizer_id` (A03).
       - Students update only the 5 editable profile columns.
       - `messages` and `reports` default to deny.
  5. `…0500_game_functions`
     - `create_game`, `update_game`, `join_game`, `leave_game`, `get_game` and `health_check`.
     - D04 campus-time conversion: rejects nonexistent times and requires an offset for ambiguous ones.
     - Strict input parsing with field errors, and unknown keys rejected.
     - Shared row-lock protocol and stable error codes.
     - Fixed `search_path`, with EXECUTE granted only where needed.
  6. `…0600_avatar_storage`
     - Private `avatars` bucket: JPEG/PNG/WebP, 2 MiB.
     - Read by confirmed students only; write/update/delete only in the owner's folder.
- **Generated types:** `app/src/data/database.types.ts` (`npm run db:types`). CI diffs them against the migrations.
- **Data adapters** in `app/src/data/`:
  - Typed `createDataClient`, which uses the publishable key plus the caller's session and never the secret key.
  - `game-repository.ts`: get/create/update/join/leave, each a single RPC call.
  - `game-dto.ts`: zod-validated mapping of RPC JSON.
  - `errors.ts`: database error → `AppError` mapping that leaks no SQL or constraint names.
  - `health.ts`.
- **Application ports:** `src/application/ports.ts`, plus the `GameDetail` and `ParticipationResult` DTOs. `GameSummary.organizerName` is now nullable (A03).
- **Readiness:** `/api/health/ready` does a real `health_check()` round-trip with a 2 s timeout.
- **Vocabulary (A07/A08):** `src/domain/vocabulary.ts` now has id+label lists, the location→sport map and helpers.
  - Updated to match: the card visuals for all 13 sports, the preview sample data (including a visitor-view card) and the gallery select.
- **Tests and tooling:**
  - `vitest.db.config.mts` and `tests/db/` (7 files).
  - The global setup refuses non-local targets and deletes only this run's `bp-test-<runId>-*` records.
  - `scripts/seed-local.mjs` (`npm run db:seed`): local-only demo accounts and time-relative games through the real RPCs. It prints no secrets.
  - A CI `database` job was added. It has **not run** because there is no remote.
- **Docs:**
  - `app/supabase/README.md`: environment setup, the security model, hosted setup steps (the hook must be enabled in the dashboard) and administrator provisioning.
  - `app/README.md` updated.
  - Dated amendments appended to `docs/data-and-api-contracts.md` and `docs/requirements-traceability.md`.

## Decisions and deviations

- **Password maximum: 72, not 128 — confirmed by the owner as decision-log A09 (2026-11-05).** Supabase Auth rejects passwords longer than 72 characters (bcrypt limit). This was verified by a test that accepts 72 and rejects 73. `LIMITS.password` is 8–72.
- **Ids instead of labels.** Sports, locations, skill and atmosphere are stored as stable snake_case ids, with labels in the reference tables and domain. This follows A07 ("correct names later with a small migration").
- **`get_game` RPC as the only public detail path.** Visitors can't read `participations` or `profiles` at all, and can't read `games.organizer_id`. Rosters come only from `get_game`, which applies A03. Discovery listing with counts (Stage 6) needs a similar safe function, because visitors can't count participation rows themselves.
- **`service_role` has zero table privileges.** The secret key is used only for Auth admin calls in tests and the seed script. Fixtures that ordinary roles can't create (administrator role, time shifts, removal) use a direct owner connection in test setup only.
- **Defense in depth.** Capacity, lifecycle, organizer-membership and role rules are enforced again in triggers, so they hold even for the database owner, not just inside the RPCs.
- **Profile sports stay `text[]` + `jsonb`,** as the contract specifies, validated by a trigger against the `sports` table (arrays can't have foreign keys).
- **The phase prompt names the handoff `phase-02.md`.** Per your instructions it is `stage-02.md`.

## Validation (actually executed, 2026-11-05, Windows 11, Node 24.18.0, Docker 29.9.2)

| Command (in `app/`) | Result |
|---|---|
| `npm run db:reset` (empty → all 6 migrations) | applied cleanly, repeated 4 times |
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **64/64 unit tests** (11 files), build of 19 routes |
| `npm run test:db` (fresh reset) | exit 0: **92/92** in 7 files |
| `npx playwright test` | **47/47 passed** (shell, axe, responsive; includes the updated `/preview`) |
| `curl /api/health/ready` (production build) | 200 `database: ok`; 503 `unreachable` with the REST/Kong containers stopped; 200 again after restart |
| Mutation check: removed `FOR UPDATE` and disabled the capacity trigger in the local DB | the race tests **failed** as expected (10 and 20 winners, count 14 > capacity 6); then the DB was rebuilt from migrations |
| `grep` of `.next/static` for the secret key's name and value | 0 / 0 |
| Manifest check (`[unchanged source]` files and prompts) | all OK. The 2 adapted docs differ because of the committed A01–A08 amendments. |
| `supabase gen types` diffed against the committed file | identical |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stage 1 (minimatch). Unchanged. |

What the 92 database tests cover:
- **Migrations:** RLS is on for every table; `messages` and `reports` have no grants; every SECURITY DEFINER function has a fixed `search_path`; visitors can execute only `get_game` and `health_check`. Reference data equals `vocabulary.ts` and is read-only.
- **Auth boundary:** sign-up rejects gmail, subdomain, suffix and look-alike domains with 403, and nothing is stored. The admin API is also refused, and the trigger backstop works. An eligible sign-up stays unconfirmed, sign-in is blocked (`email_not_confirmed`), and a metadata role of `administrator` is ignored. Passwords: 7 characters are rejected, and 72 versus 73 is tested as above.
- **Profiles:**
  - Students see and edit only their own profile.
  - Visitors are denied.
  - Invalid values are rejected: blank/long name, long bio, unknown sport, skill keys outside preferred sports, `all_levels` as a profile skill, an avatar path in another user's folder or using `..`.
  - Role, id and timestamp updates are denied, as are insert and delete. The role guard also blocks the owner's plain SQL.
  - Provisioning isn't reachable through the API but works through the documented owner path.
  - `ensure_profile` recreates a missing profile idempotently.
- **Visitors (A03):** `get_game` returns counts with null organizer, participants and viewer, and no names or ids. Reading `organizer_id`, request columns or `*` is denied. No access to participations, profiles, messages or reports. All write RPCs return 401. Direct writes are denied.
- **Students:** the limited roster projection only (no email, role or bio). Own membership rows only. Direct insert/update/delete on participations and games is denied, even for the organizer. No access to messages or reports. A non-organizer edit is FORBIDDEN, an administrator gets no edit privilege, and a forged JWT gets 401.
- **Removed games:** NOT_FOUND for details, join, leave and edit, including for the organizer and members; hidden from listing. Missing and malformed ids also return NOT_FOUND.
- **create_game:**
  - Atomic organizer membership.
  - Campus time is stored as UTC.
  - Idempotent retry; a different payload gives IDEMPOTENCY_CONFLICT; request ids are scoped per organizer.
  - Validation returns field errors and writes nothing. Cases: capacity bounds, fractional values and text; lengths; sport not offered at the location (A07); wrong timezone; past time; bad offset.
  - DST: the spring-forward gap is rejected; the fall-back hour needs an offset, and both offsets are one hour apart.
- **update_game:** a no-op keeps `is_updated` false; a real edit sets it; a stale version gives VERSION_CONFLICT; capacity below attendance is rejected; STARTED after the start time; moving the game into the past is rejected.
- **join/leave:** idempotent retries, FULL, the organizer can't leave, STARTED at the start time, past games remain readable.
- **Integrity (owner role):** check constraints and FKs, the deferred organizer-membership check, the (game, user) primary key, the capacity trigger on direct inserts, immutable memberships and organizer, report target and uniqueness rules, message limits and idempotency, full rollback of a transaction that fails late, cascade cleanup.
- **Concurrency:**
  - **20 distinct signed-in students** race for the last spot through PostgREST, 3 rounds: exactly 1 winner, 19 FULL, count 3/3, and details, roster and the winner's own rows agree.
  - The same race on **20 parallel PostgreSQL connections** impersonating the students' JWTs: exactly 1 commit.
  - Capacity edit versus 10 joins, 3 rounds: never overcapacity, and the edit either wins (max 6) or fails with VALIDATION.
  - 10 simultaneous creates with the same request id produce 1 game.
- **Storage:** an owner upload can be read by another student. Visitors can't read, list, use a public URL or upload. A student can't write, overwrite or delete in another student's folder. SVG and files over 2 MiB are rejected. The owner can delete.

Coverage of the DB suite over `src/data` (`npm run test:db:coverage`): `game-repository.ts` 96%, `game-dto.ts` 95% statements. `errors.ts` and `health.ts` are also covered by the unit tests.

**Not verified:**
- The CI workflow (no remote).
- A hosted Supabase project, including whether the dashboard hook setting works there.
- Real email delivery (local Mailpit only; hosted needs SMTP, per A01).
- Avatar content validation and re-encoding (Stage 4).
- Messaging and moderation policies (phases 10–11; currently default deny).

## Open issues

- `app/.env.local` was created locally (gitignored) with the local stack's URL and keys plus a random `LOCAL_SEED_PASSWORD`, so readiness and the seed work. Regenerate it from `npm run db:status` if the stack is recreated.
- The local database is currently reset with no demo data. Run `npm run db:seed` to add the demo accounts and games.
- Hosted setup requires manual dashboard steps (hook, confirmation, SMTP, URLs). They are listed in `app/supabase/README.md`.
- npm audit advisories in dev tooling, carried over from Stage 1.

## How to review

```bash
cd app
npm run db:start      # Docker Desktop must be running
npm run db:reset      # rebuild from migrations
npm run test:db       # 92 database tests
npm run check
npm run db:seed       # optional demo data; then open Studio at http://127.0.0.1:54323
```

## Next stage — Stage 3: Authentication (phase 03)

Prerequisites are met: the local stack, the confirmation flow, the Auth hook, profile bootstrap and `ensure_profile()` are in place. Before starting, read `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`.

Work:
- `@supabase/ssr` cookie-based server and browser clients that produce the same `DataClient` type.
- Register, confirm (`/auth/callback`, local Mailpit), sign in, sign out and password reset with an exact `@cpp.edu` check in the form (the database already enforces it).
- The A09 password policy (8–72 characters).
- Safe local redirects only.
- The D07 bootstrap-retry UI using `ensure_profile`.
- Session-aware account area.
- Tests against the real local Auth.
