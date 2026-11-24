# Bronco Pickup — rules for every AI coding agent

This is the single rulebook for any AI agent working in this repository: Codex, Antigravity/Gemini, Claude Code, Cursor or anything else. `CLAUDE.md` and `GEMINI.md` only point here. When a rule changes, change it here.

Bronco Pickup is a web app for Cal Poly Pomona students to create, find and join pickup games. It's a three-person CS 4800.02 (Fall 2026) team project. The Assignment 2 initial release is done; the team is now building the final project.

## Start of every session

Read these in order before doing anything else:

1. `docs/roadmap.md`: what's done, what's next, who owns each item.
2. `docs/progress-checklist.md`: stage status.
3. The latest `docs/phase-handoffs/stage-NN.md`: what the last stage did, how it was checked, open issues.
4. `docs/implementation-plan.md`: stages, authorities, working rules (read the amendments at the end too).
5. For a stage built from a phase prompt: that prompt in `implementation-prompts/` (see "Phase prompts" below).

Then confirm with the person you're working for which roadmap item you're doing, if they haven't said.

## Who's on the team

| GitHub | Name |
|---|---|
| `cristiangramada` | Cristian (repository owner): hosting, polish, final package |
| `jen-exe` | Jennifer: Stages 10–11 |
| `Gibson74` | Garrison: Stages 12–13 |

The order is in `docs/roadmap.md`: Jennifer first, then Garrison, then Cristian. You work for the person running you. They approve your stage; you don't need anyone else's approval to start it. Another teammate reviews the pull request.

## Authorities

- **Requirements:** `functional-requirements.md` (FR-01–FR-12, NFR-01–NFR-11). Original wording wins over any summary.
- **Defaults and decisions:** `docs/decision-log.md`. A change to a requirement or default needs a new dated entry there, agreed by the team.
- **Contracts:** `docs/data-and-api-contracts.md`. Update it when your stage changes a contract.
- **Visual reference:** `BroncoPickup-UI.html` (preferred), then `Cristian-bronco-pickup-prototype.html`. Both prototypes simulate behavior; never copy their fake sign-in, sample identities or local state.
- **Course assignment text:** `ASSIGNMENT_2.txt`.

## Working rules

- **One stage at a time.** Do the stage you were given, run the checks, write `docs/phase-handoffs/stage-NN.md` (use `docs/phase-handoffs/TEMPLATE.md`), update `docs/progress-checklist.md`, `docs/roadmap.md` and `docs/requirements-traceability.md`, then stop and wait for the person you work for.
- **Never claim a check passed that you didn't run.** Record exact commands and results. Never present simulated sign-in, fake saves or mock data as working; label unfinished screens as pending.
- **No secrets** in committed files, browser code, logs, handoffs or submission ZIPs. Secrets live only in untracked `app/.env.local`; only `app/.env.example` (empty values) is committed. Never use the Supabase secret key for ordinary student requests.
- **Read-only files.** Never modify these:
  - the root original materials: `functional-requirements.md`, the PDFs and DOCX files, `BroncoPickup-UI.html`, `Cristian-bronco-pickup-prototype.html`, `bronco-pickup-software-architecture.svg`;
  - `implementation-prompts/`;
  - `ASSIGNMENT_2.txt`, `CLAUDE_START_HERE.txt`, `PACKAGE_MANIFEST.txt`.
- **`CLAUDE_START_HERE.txt` is historical.** It was the starting brief for the first build. Ignore its "build from scratch" and "continue between phases without asking" instructions; this file and the implementation plan replace them.
- **Docker Desktop must be running** for the database tests (`npm run test:db`) and the browser tests (`npx playwright test`). If it isn't, tell the person and wait. Don't skip those tests.

## Phase prompts

The final-project stages use the phase prompts in `implementation-prompts/` as their task description. The prompts were written before this team workflow, so map them like this:

| Stage | Roadmap item | Phase prompt |
|---|---|---|
| 10 | Remove atmosphere | none (team decision; see the roadmap) |
| 11 | Game-room messaging (FR-10) | `10-game-room-messaging.md` |
| 12 | Reporting and moderation (FR-12) | `11-reporting-and-moderation.md` |
| 13 | Final acceptance | `12-quality-and-acceptance.md` (the parts Stage 9 left pending) |
| 14 | Deployment and final handoff | `13-deployment-and-handoff.md` |

- Where a prompt says to write `docs/phase-handoffs/phase-NN.md`, write `docs/phase-handoffs/stage-NN.md` with the **stage** number instead (for example, prompt 10 → `stage-11.md`).
- Where a prompt says "Prerequisites: Phases 00–09 are complete", that's true: Stages 1–9 covered them. Check the latest handoff for the actual state.
- A prompt's "Delivery window: Sprint N" is the original course plan; follow the roadmap's order instead.

## Git

Full rules: `CONTRIBUTING.md`. In short:

- **Branch first.** Before editing, create a branch from the latest `main` named `type/short-description` (e.g. `feat/stage-11-messaging`, `fix/join-button-focus`).
- **Conventional Commits** for commit messages and PR titles: `type(scope): summary`. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`, `chore`, `revert`. Imperative, lower case, no period, first line ≤ 72 characters.
- **Commit only when the person asks.** Then push the branch and open a pull request into `main`.
  - The PR uses the template in `.github/pull_request_template.md`: what changed, checks run with results, what wasn't verified.
  - Never push to `main`. Never merge; people merge.
- **No AI attribution anywhere.**
  - No `Co-authored-by` trailers for any AI tool (Claude, Codex, Gemini or other).
  - No "Generated with…" lines in commits, tags, PR titles or descriptions, issues or comments.
  - If your tool adds such a line by default, remove it.
- **Commits are the person's.** Use the person's own Git identity (`git config user.name` / `user.email`); never change it.

## Working in parallel

The stages mostly run one after another, but some work overlaps: Cristian's staging deploy (14a) runs alongside Jennifer's stages, and fixes can land at any time. So another branch may be in progress while you work.

- **Merge the latest `main` into your branch** before opening the PR, and again if `main` moves before yours is merged. Then re-run the checks.
- **Migrations:** name new files `app/supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql` using the current date and time, so they sort after everything already on `main`.
  - Never edit a migration that is already on `main`; add a new one.
  - After merging `main`, run `npm run db:reset` so your local database has everyone's migrations.
- **Generated types:** after any schema change, and after merging `main`, regenerate `app/src/data/database.types.ts` with `npm run db:types`. CI fails if it doesn't match the migrations.
- **Shared docs:** the checklist, roadmap and traceability files are edited by every stage. Resolve their merge conflicts by keeping both sides' entries.
- **Stay in your lane:** touch only the files your stage needs. If you must change shared code, such as `src/components/` or the layout, say so in the PR so the other teammates know.

## The app

- The app lives in `app/` (Next.js 16, React 19, TypeScript, Tailwind 4, Supabase). Run commands from there.
- Setup, scripts and the code map: `app/README.md`. Team setup: `docs/onboarding.md`.
- Next.js-specific agent notes: `app/AGENTS.md`. This Next.js version differs from older ones; read the bundled docs it points to before writing Next.js code.
- The checks:
  - `npm run check`: lint, typecheck, unit tests, build;
  - `npm run test:db`: needs Docker;
  - `npx playwright test`: needs Docker.

  CI runs all three on every pull request.
