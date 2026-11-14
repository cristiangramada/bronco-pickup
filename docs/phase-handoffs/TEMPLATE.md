# Stage NN Handoff — <stage name>

<!-- Copy this file to stage-NN.md (NN = the stage number from docs/roadmap.md, not the phase-prompt number). Fill in every section; write "none" rather than deleting one. Never list a check as passed unless you ran it. No secret values anywhere. -->

Date: YYYY-MM-DD · Owner: `<GitHub username>` · Phase prompt: `implementation-prompts/NN-….md` (or "none") · Branch: `type/short-description` (from `main` at `<commit>`) · Status: **<in progress | complete locally, waiting for the owner's review | merged via PR #N>**

## Completed work

What the stage delivered, by feature. Name the actual routes, use cases, database tables, functions (RPCs) and migrations.

### Files

- New:
- Changed:
- Migrations: file names, and where they were applied (local stack only, or which hosted project).

## Decisions and deviations

Choices made during the stage and why. Name any decision-log entry added or amended, and any contract changed in `docs/data-and-api-contracts.md`.

## Validation

Actually executed, with the date, OS, Node version and environment.

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | |
| `npm run test:db` | |
| `npx playwright test` | |

**Not verified:** what wasn't checked, and why (for example, missing infrastructure or human participants).

## Open issues

Known problems, pending gates, follow-ups for later stages.

## How to review

Commands and clicks a teammate can follow to see the stage working.

## Next

Whether the next stages' prerequisites are met, and what they need from this one.
