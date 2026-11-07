# Bronco Pickup — agent instructions

Start every chat by reading, in order:
1. `docs/progress-checklist.md` — current stage status.
2. The latest `docs/phase-handoffs/stage-NN.md` — what was done, validation, open issues, next stage.
3. `docs/implementation-plan.md` — stages, authorities, working rules.

Key rules (details in the plan):
- Work only on the approved stage, run checks, write the handoff, update the checklist, then stop and wait for approval.
- Requirements authority: `functional-requirements.md`. Defaults: `docs/decision-log.md`. Contracts: `docs/data-and-api-contracts.md`. Visual reference: `BroncoPickup-UI.html`.
- Do not modify root original materials or `implementation-prompts/`.
- Never claim unexecuted tests passed; never present simulated auth or fake saves as working.
- No secrets in committed files, browser code or the submission ZIP.
- Git: no AI attribution anywhere — no `Co-Authored-By` trailers, "Generated with" lines or similar in commits, tags or PRs. Commit only when the user asks.
- Git: follow `CONTRIBUTING.md`. Before editing, create a branch from the latest `main` named `type/short-description` (e.g. `feat/stage-06-discovery`, `fix/e2e-signin-race`). Commit messages and PR titles use Conventional Commits: `type(scope): summary` (types `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`, `chore`, `revert`; imperative, lower case, no period, first line ≤ 72 characters). Push and open a PR into `main`; never push to `main` or merge yourself.

App code lives in `app/` (Next.js). Run commands from there; see `app/README.md`.
