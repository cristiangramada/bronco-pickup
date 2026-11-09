# Stage 9 Handoff — Quality checks & Assignment 2 package

Date: 2026-11-08 · Phase prompt: `implementation-prompts/12-quality-and-acceptance.md` (initial-release parts only) · Branch: `feat/stage-09-quality-package` (from `main` at `6da4a16`) · Status: **complete, approved by the owner (2026-11-08)**

Committed on `feat/stage-09-quality-package` (`42dc7a0`, CI fix `e395ccb`) and merged to `main` via PR #13 (2026-11-08, merge commit `2525cc3`). CI passed on the PR and on `main`. Not submitted to Canvas. Measured results per criterion: [`../acceptance-report.md`](../acceptance-report.md). Feature status: [`../implemented-vs-pending.md`](../implemented-vs-pending.md).

## Completed work

- **Docs fix:** Stage 8's merge recorded (PR #12, merge commit `6da4a16`) in `progress-checklist.md` and `stage-08.md`, the way Stage 7's was.
- **The three Stage 8 open issues, fixed:**
  1. **`update_game` start-time race.** New migration `app/supabase/migrations/20261108000100_update_game_start_check.sql` compares both start checks with `clock_timestamp()` after the game lock (was `now()`, the transaction start). New race test in `app/tests/db/game-management.test.ts` ("start-time race (D05)"):
     - the old function, applied temporarily, **fails** it: the edit committed after kickoff (`ok: true`) and moved a started game days into the future;
     - with the fix it **passes**: `STARTED`, row unchanged, game shown as started.
  2. **Join near the top on phones.** `/games/[id]` is now three blocks in reading order: key facts → availability with Join/Leave (and the organizer card) → description and players. Below 1024 px they stack in that order, and the facts use two columns on phones.
     - From 1024 px the facts and description still join into one card on the left (no row gap, shared border, each block's shadow clipped at the seam), with the availability column on the right as before.
     - At 375 px Join moved from y = 1347 (below "About this game" at 936) to above it.
  3. **Long display name in the sidebar.** The account block's grid now has a `minmax(0, 1fr)` column, so the name truncates with an ellipsis inside the sidebar. The full name stays in the accessible text and a `title` tooltip.
- **Quality pass:**
  - **`app/e2e/release.spec.ts`:** the whole create → discover → join → My Games → leave flow at 375/768/1024/1440 px, through the app's own controls. Every screen gets layout checks and axe (0 serious/critical). There is a keyboard-only run at 375 and 1440 with a focus-indicator check, and a self-test proving the layout checker catches each kind of problem. The checker is `app/e2e/support/layout.ts`.
  - **`app/e2e/security.spec.ts`:**
    - cache isolation: signed-in HTML and RSC responses are `private, no-store`, and nothing reaches another account or a visitor;
    - auth expiry while pages are open: join, create, edit and profile save are refused, and nothing is written;
    - secret handling: no browser script contains the secret key, its name, a `sb_secret_` key or the seed-password name.
  - **Coverage:** authentication was **57.7%**, below the 80% gate. New unit tests for the account Server Actions, session helpers, request proxy and session refresh, and the sign-in/register forms: `src/features/auth/actions.test.ts`, `forms.test.tsx`, `src/server/session.test.ts`, `src/data/supabase-proxy.test.ts`, `src/proxy.test.ts`. Now 81.4% unit and 88.2% unit + database. All five implemented critical modules pass (table in the acceptance report).
  - **Re-runs:** the 20-contender final-slot race and the cross-view agreement checks, on the final code.
- **Assignment 2 package** in `deliverables/assignment-2/` (ignored by Git: generated, large binaries):
  - `BroncoPickup-Assignment2-source.zip`;
  - `BroncoPickup-Assignment2-screenshots.zip`;
  - `screenshots/` (56 PNGs + `README.md` index);
  - `README.md`: the package guide, which maps each assignment item to a file. The source ZIP also contains it as `ASSIGNMENT-2-PACKAGE.md`.
- **Screenshot tool:** `app/scripts/capture-screenshots.mjs` drives the production build with the seeded demo accounts. Every image is captioned LOCAL DEMO DATA, REAL OPERATION or PENDING FEATURE.
- **New docs:**
  - `README.md` at the root: setup from a fresh clone or the ZIP, demo accounts, checks, troubleshooting;
  - `docs/acceptance-report.md`;
  - `docs/implemented-vs-pending.md`;
  - Stage 9 sections in `app/README.md`, `docs/requirements-traceability.md` and `docs/data-and-api-contracts.md`.

### Files

New:
- `README.md`, `docs/acceptance-report.md`, `docs/implemented-vs-pending.md`, `docs/phase-handoffs/stage-09.md`
- `app/supabase/migrations/20261108000100_update_game_start_check.sql`
- `app/e2e/release.spec.ts`, `app/e2e/security.spec.ts`, `app/e2e/support/layout.ts`
- `app/src/features/auth/actions.test.ts`, `app/src/features/auth/forms.test.tsx`, `app/src/server/session.test.ts`, `app/src/data/supabase-proxy.test.ts`, `app/src/proxy.test.ts`
- `app/scripts/capture-screenshots.mjs`

Changed:
- `app/src/app/(app)/games/[id]/page.tsx` (block order and desktop seam), `app/src/components/layout/account-area.tsx` (sidebar name), `app/src/components/ui/icon.tsx` (home icon, owner review below)
- `app/tests/db/game-management.test.ts` (start-time race)
- `.gitignore` (`/deliverables/`), `app/README.md`, `docs/data-and-api-contracts.md`, `docs/requirements-traceability.md`, `docs/progress-checklist.md`, `docs/phase-handoffs/stage-08.md`

The migration was applied to the **local** stack only (`npm run db:reset`). `src/data/database.types.ts` is unchanged: the generator output still matches.

## Decisions and deviations

- **Scope:** only the initial-release parts of phase 12, as instructed. Not run, and left **pending** rather than simulated:
  - the load test (NFR-02);
  - uptime (NFR-03);
  - the 5-student study (NFR-04);
  - the real browser matrix (NFR-09);
  - hosted cost (NFR-11);
  - deployment.
- **NFR-08** is reported as partial. 20 consecutive runs of the flow passed, but without messaging and with two fresh accounts per run, not three fixed accounts.
- **The phone fix reorders blocks rather than adding a second Join bar.** A duplicate control would mean two Join buttons with separate state, duplicate ids and a confusing screen-reader experience. Reading order now matches visual order at every width. The organizer card comes before the description on small screens, which also puts "who's hosting" near the top.
- **Coverage is reported two ways**, unit only and unit + database integration (merged per file), with the module boundaries listed in the report. Pages under `src/app/` are excluded from coverage, as configured since Stage 1; Playwright covers them but reports no coverage.
- **Auth-expiry test outcome:** either "session ended" or the tab sent to sign-in. When one tab notices the sign-out, the app (AuthSync) reloads the others, so the test opens each stale page in its own browser context. A refused action may also re-render the page as signed out. Either outcome is accepted; the database assertions (nothing written) are the actual check.
- **SRS and Use Case Specification:** the package uses the consolidated `docs/software-requirements-specification.md` and `docs/use-case-specification.md`, plus `functional-requirements.md` and the UML PDF. **No separate original SRS or Use Case Specification document from the in-class exercises is in the repository.** I did not write one; see Open issues.
- The phase prompt names the handoff `phase-12.md`; per your instructions this is `stage-09.md`.

## Validation (actually executed, 2026-11-08, Windows 11, Node 24.18.0, Docker 29.9.2, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| Start-time race against the old `now()` check (applied temporarily, then the migration re-applied) | **fails** with the old check (`ok: true` after kickoff); passes with the fix |
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **432/432 unit tests** (42 files; 47 new), build of all routes |
| `npm run db:reset` then `npm run test:db` | **237/237** (16 files; 1 new); `cross-view agreement checks passed: 58` |
| `npx playwright test` (production build on :3100) | **144/144**, twice in a row on the final code (10 new: 4 widths + 2 keyboard + checker self-test in `release.spec.ts`, 3 in `security.spec.ts`) |
| `npx playwright test e2e/release.spec.ts -g "whole workflow" --repeat-each=5 --workers=1` | **20/20** consecutive runs |
| `npx playwright test e2e/security.spec.ts --repeat-each=5` | 15/15 |
| Mutation check: Stage 8 sidebar and details-page code restored temporarily, spec re-run | 4 failures (sidebar name past the edge at 768/1024/1440; Join below the description at 375); passes with the fixes |
| Coverage (`npx vitest run --coverage`, `vitest.db.config.mts --coverage`, JSON merged per file) | authentication 81.4 / 88.2%, game creation 86.1 / 94.8%, filtering 82.0 / 86.0%, participation 98.6 / 98.6%, My Games 100 / 100% (unit / combined) |
| `supabase gen types typescript --local --schema public` diffed against the committed file | identical |
| Secrets: `.next/static` (secret value, `SUPABASE_SECRET_KEY`, `sb_secret_…`, `sharp`); tracked and new repository files (secret value) | 0 / 0 / 0 / 0; 0 |
| Response headers (`curl` and the security spec) | personalized pages and RSC payloads `private, no-cache, no-store, max-age=0, must-revalidate` |
| After the final runs: test users, games, avatar objects, test triggers | 0 / 0 / 0 / 0; `npm run db:seed` then restored 4 demo accounts and 11 games |
| Screenshots: `node --env-file=.env.local scripts/capture-screenshots.mjs ../deliverables/assignment-2/screenshots` (fresh `db:reset` + `db:seed`, production build) | 56 images, checked by eye: details layout at 1440 and 375, My Games, pending pages. The first run showed the phone's fixed bottom bar mid-page in full-page captures; the script now pins it to the page end for the capture (noted in the screenshots README). |
| **Source ZIP check:** extracted to a scratch folder | 272 entries (271 repository files + the package guide); no `node_modules`, `.next`, test results, reports, coverage, `.git`, `*.tsbuildinfo` or `.env*` except `app/.env.example` (all values empty); every required file present (setup README, lockfile, `.env.example`, 11 migrations, docs, original materials) |
| Source ZIP secret scan (all 272 files) | 0 matches for the real `SUPABASE_SECRET_KEY` and `LOCAL_SEED_PASSWORD` values, `sb_secret_…`, the local JWT secret, signed JWTs, private keys. A generic `password = "…"` pattern matched only made-up test passwords and `env(...)` references in Supabase's default `config.toml`. |
| From the extracted ZIP: `npm ci`, `npm run env:local`, `npm run check`, `npm run test:db`, `next start` | all exit 0: 432/432 unit, 237/237 database, `/api/health/ready` = ready; scratch copy deleted afterwards |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–8 |

The source ZIP was rebuilt once more after this handoff and the checklist were written, so that it includes them. The final ZIP was re-listed and re-scanned (results under "Package" below). The code in it is identical to the copy that passed `npm ci`/`check`/`test:db`.

### Service costs and usage

Local Supabase in Docker and a local Node server only: $0. No hosted Supabase, Vercel or email provider was used.

**Not verified:**
- Real Chrome/Edge/Firefox/Safari, physical phones, manual screen readers.
- Load (25 users), uptime, the usability study, hosted billing.
- The CI workflow (nothing pushed).
- Sign-in without JavaScript.

## Package

`deliverables/assignment-2/` at the repository root (absolute: `C:\Users\Cristian\CS\BroncoPickup-Claude\deliverables\assignment-2\`):

| Item | Contents |
|---|---|
| `BroncoPickup-Assignment2-source.zip` (≈ 1 MB) | top folder `bronco-pickup/`: the repository's files (tracked + new, `.gitignore` applied, plus a safety-net filter) and `ASSIGNMENT-2-PACKAGE.md`. Final build: 273 entries, 0 forbidden paths, 0 secret matches, setup README, lockfile, `.env.example`, this handoff and the checklist present. |
| `BroncoPickup-Assignment2-screenshots.zip` | top folder `bronco-pickup-screenshots/`: `desktop/` (28), `phone/` (28), `README.md` |
| `screenshots/` | the same, unzipped |
| `README.md` | package guide: what to upload, where each assignment item is, what is pending |

To rebuild after changes:
1. `npm run db:reset && npm run db:seed`;
2. production server on :3100;
3. the screenshot command above;
4. zip the output of `git ls-files -co --exclude-standard` (the ZIPs were built that way, with a small Python script that also drops `node_modules`, `.next`, test output, `.env*` other than `.env.example`, `*.tsbuildinfo` and `deliverables/`).

## Owner review (2026-11-08)

- **Discover home icon redrawn.** The icon copied from `BroncoPickup-UI.html` was lopsided: the left wall started under the roof's eave, the right wall was flush with it, and the door was off-centre. It is now symmetric about the centre, with both walls meeting the roof line and a centred door, at the same size and stroke weight. Checked: rendered old and new side by side by eye; `npm run check` exit 0 (432/432 unit) and `npx playwright test` 144/144 after the change. `npm run test:db` was not re-run (no database change since its 237/237 run).
- **First CI run on GitHub (Linux) failed in `release.spec.ts` only; both causes were in the test, not the app:**
  - At 375 px the page had scrolled "Host a game" under the sticky phone header, and the layout checker reported it as an overlap. The checker now compares only controls in the same layer (page flow, or the same fixed/sticky bar), so content scrolling under a bar passes and an overlap inside one bar still fails. A new self-test covers both cases; with the old checker it fails with the exact CI error.
  - Once, at 1440 px, axe ran right after joining while the page `<title>` was briefly absent during the re-render (passed on retry). `checkScreen` now waits for a non-empty title before running axe.
  - Locally after the fix: `npx playwright test` 145/145 (144 + the new self-test); ESLint and typecheck clean.
- **The package above predates the icon fix**, so its screenshots and source ZIP show the old icon. Rebuild the package from `main` after this branch is merged, before submitting.
- **Submission format (owner decision, after the merge):** the Canvas submission needs only the source ZIP and screenshots; the Business Plan, SRS, Use Case and Architecture documents were inputs for building the app, not separate uploads. The rebuilt package will be:
  - a **curated source ZIP**:
    - `app/` unchanged;
    - the reader-facing docs (SRS, use cases, contracts, decision log, traceability, acceptance report, implemented vs pending);
    - the original materials grouped in `project-materials/`;
    - the phased prompts as `ai-prompts/`;
    - a README with paths adjusted for the ZIP.

    Agent instruction files, starter-kit files, team-workflow files, stage handoffs and internal planning docs are left out. The repository itself is not reorganized.
  - a **screenshots PDF** of about 12–14 key screens at desktop and phone width, captioned.
  - **no Git link:** the repository stays private. If that changes, scan the full history for secrets before making it public, or add the instructor as a collaborator instead.
- **Atmosphere:** the team decided to remove it (FR-03 filter, FR-04 create field). It stays in this release, which matches the submitted requirements, and is removed on its own branch after Stage 9 is merged. `functional-requirements.md` is a root original that agents don't edit, so the change needs a decision-log entry and the team's agreement.

## Open issues

- **Original SRS / Use Case Specification:** ASSIGNMENT_2.txt asks to attach the SRS and Use Case Specification "created in the in-class exercises". The repository has only the consolidated Markdown versions (adapted from the team's requirements in the starter package), `functional-requirements.md` and the UML PDF. If the team has the original in-class documents, add them to the package before submitting.
- **Git link:** optional for this assignment. Check the GitHub repository's visibility before sharing it.
- **Pending for the final project:** FR-10, FR-12; NFR-02/03/04/09/11; the message steps of NFR-01/05/06/08/10; deployment (phase 13).
- Carried over: no cancellation (A05); no notification when a joined game is edited; fast successive filter changes push several history entries; search is accent-sensitive; npm audit dev-tooling advisories.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running
npm run db:reset            # applies 20261108000100_update_game_start_check.sql
npm run check
npm run test:db             # incl. the start-time race in tests/db/game-management.test.ts
npx playwright test         # incl. e2e/release.spec.ts and e2e/security.spec.ts
npm run db:seed && npm run dev
```

Look at a game on a phone-width window: Join is right after the date/place/level. On desktop the page looks as before. Sign in as `demo-student-b@cpp.edu` (password `LOCAL_SEED_PASSWORD` in `.env.local`): the sidebar name ends with "…" instead of running past the edge. Then open `deliverables/assignment-2/README.md` and the screenshots.

## Next

The Assignment 2 prerequisites (FR-01–FR-09, FR-11 verified; README, screenshots, checklist) are met and this stage is merged. Next: rebuild the package from `main` in the curated format above and submit it; then remove atmosphere on its own branch. The final-project work remains:
- messaging (phase 10);
- reporting and moderation (phase 11);
- the remaining phase 12 acceptance work (load, usability, browsers);
- deployment (phase 13).
