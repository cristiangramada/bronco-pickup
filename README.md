# Bronco Pickup

A responsive web app for Cal Poly Pomona students to create, find and join pickup games on campus, talk in a game room, and see their upcoming games. CS 4800.02 (Fall 2026) team project; this is the **final project release (1.0, 2026-12-10)**.

- **Live:** https://broncopickup.me (Vercel + Supabase, free plans). The steps below run the same app on your own machine with a local Supabase stack in Docker.
- **Final-project documents:** [project charter](docs/project-charter.md), [technical design](docs/technical-design-specification.md), [domain model](docs/domain-model.md), [test plan and results](docs/test-plan-and-results.md), [build and deployment](docs/build-and-deployment.md), [release notes](docs/release-notes.md).

- What works and what is still pending: [`docs/implemented-vs-pending.md`](docs/implemented-vs-pending.md)
- Measured results of the quality checks: [`docs/acceptance-report.md`](docs/acceptance-report.md)
- Requirements: [`functional-requirements.md`](functional-requirements.md) (authority), [`docs/software-requirements-specification.md`](docs/software-requirements-specification.md), [`docs/use-case-specification.md`](docs/use-case-specification.md)
- App details for developers: [`app/README.md`](app/README.md)

## What you need

| Tool | Version | Notes |
|---|---|---|
| Git | any recent | only if you clone instead of unzipping |
| Node.js | **24 LTS** (the app refuses other majors) | includes npm 11; `app/.nvmrc` says `24` |
| Docker Desktop | running | the local Supabase stack (database, Auth, Storage, test inbox) runs in containers; the first start downloads the Supabase container images |
| Free ports | 54320–54329, 3000 | Supabase local services and the app |

Windows, macOS and Linux all work. Commands below are for a terminal (PowerShell, Git Bash, zsh or bash).

## Set up from a fresh clone (or from the source ZIP)

```bash
git clone https://github.com/cristiangramada/bronco-pickup.git
cd bronco-pickup/app
```

From the ZIP instead: unzip it, then `cd` into its `app` folder.

```bash
npm ci
```

Start Docker Desktop and wait until it says it's running, then:

```bash
npm run db:start
```

The first run takes several minutes (image downloads). It applies every migration in `app/supabase/migrations/` to a fresh local database.

```bash
npm run env:local
```

This writes `app/.env.local` with the local stack's URL and keys and a random `LOCAL_SEED_PASSWORD`. It never overwrites an existing file. The file stays on your machine: it is ignored by Git and is not in the source ZIP.

```bash
npm run db:seed
```

Optional: four demo accounts and eleven upcoming games, all clearly labelled "(local demo)". The demo accounts' password is the `LOCAL_SEED_PASSWORD` value in `app/.env.local`.

```bash
npm run dev
```

Open http://localhost:3000.

For the production build instead of the development server: `npm run build`, then `npm start`.

## Try it

- **Browse as a visitor:** Discover shows upcoming games, with search and five filters. Game details show counts only until you sign in.
- **Sign in with a demo account** (after `npm run db:seed`): `demo-organizer-a@cpp.edu` (hosts every demo game), `demo-student-b@cpp.edu`, `demo-student-c@cpp.edu`, `demo-admin-d@cpp.edu` (administrator role). Password: `LOCAL_SEED_PASSWORD` from `app/.env.local`.
- **Or register your own account** with any address ending exactly in `@cpp.edu`. No real email is sent: confirmation and password-reset emails land in the local test inbox (Mailpit) at http://127.0.0.1:54324. Open the newest email there and use its button.
- Then create a game, join one from another account, check **My Games**, leave, edit your game, and update your profile.

## Run the checks

All from `app/`, with the local stack running.

```bash
npm run check
```

Lint, typecheck, unit tests, production build.

```bash
npm run test:db
```

Database integration tests against the local stack: row-level security, RPCs, the 20-student final-slot race, cross-view agreement.

```bash
npx playwright install chromium
```

Once, before the first browser-test run.

```bash
npx playwright test
```

Browser tests against a production build on port 3100.

The test suites create their own throwaway `bp-e2e-*` / `bp-test-*` accounts and remove them afterwards.

## Stop, reset, troubleshoot

- Stop the local stack: `npm run db:stop`. Rebuild the database from the migrations (deletes local data): `npm run db:reset`, then `npm run db:seed` again.
- **`npm run db:start` fails:** Docker Desktop isn't running, or another Supabase project uses the same ports (`npx supabase stop --all`).
- **"Accounts are unavailable" or `/api/health/ready` shows `supabase_config: missing`:** `app/.env.local` is missing or out of date. Run `npm run env:local -- --force`.
- **`npm ci` refuses the Node version:** install Node 24 (`nvm use` in `app/`).
- **Demo sign-in fails after a reset:** run `npm run db:seed` again; it recreates the accounts with the current `LOCAL_SEED_PASSWORD`.

## Repository layout

```
app/                      Next.js app: src/, database migrations (supabase/), tests (tests/, e2e/), scripts/
docs/                     Final-project documents, SRS, use cases, contracts, decision log, traceability, stage
                          handoffs, acceptance report, implemented-vs-pending checklist, diagrams/
implementation-prompts/   The phased prompts used to build the app with an AI coding assistant
scripts/final-package/    Draws docs/diagrams/ and builds the final submission package
*.pdf, *.docx, *.html,    Original project materials: business plan, backlogs, test case specification,
*.svg, functional-…md     architecture specification and diagram, UML diagrams, UI reference, Assignment 1 prototype
```

- **Working on the project:** [`docs/onboarding.md`](docs/onboarding.md) (team setup), [`docs/roadmap.md`](docs/roadmap.md) (what's next and who owns it).
- **Contributing rules** (branches, Conventional Commits, pull requests): [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **AI agents:** [`AGENTS.md`](AGENTS.md). `CLAUDE.md` and `GEMINI.md` point to it.
