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

App code lives in `app/` (Next.js). Run commands from there; see `app/README.md`.
