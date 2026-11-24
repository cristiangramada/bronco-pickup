# Bronco Pickup Implementation Plan (approved 2026-11-05)

Independent build of Bronco Pickup. First milestone: CS 4800.02 Assignment 2 (customer-facing functional initial application, UX priority). The same codebase continues to the final project.

## Authorities

- **Instructor requirements (Assignment 2):** `../ASSIGNMENT_2.txt` — initial customer-facing functional app generated with AI; attach Business Plan, SRS, Use Case, Architecture specs and Assignment 1 prototype; submit source ZIP + screenshots; hosted/Git link optional.
- **Team requirements authority:** `../functional-requirements.md` (FR-01–FR-12, NFR-01–NFR-11).
- **Proposed implementation defaults (not requirements):** `decision-log.md` D01–D10, adopted as written unless amended.
- **Contracts:** `data-and-api-contracts.md`, `implementation-baseline.md`. Visual reference: `../BroncoPickup-UI.html` (preferred); `../Cristian-bronco-pickup-prototype.html` (supplemental).
- **Stack:** one Next.js + TypeScript + Tailwind app in `app/`, Supabase Auth/PostgreSQL/RLS/Storage, Vercel later. No separate backend.

## Working rules

- One stage per approval. After each stage: run checks, write `phase-handoffs/stage-NN.md`, update `progress-checklist.md`, stop. This overrides the starter file's "continue automatically" instruction.
- Root originals and `implementation-prompts/` are never modified. Changes to `docs/` specs are dated amendments.
- Never claim unexecuted tests passed. Never present simulated sign-in or fake saves as working; previews/unfinished routes are labeled.
- Secrets stay in untracked `.env.local`; only `.env.example` is committed/packaged. No service-role key in browser code.

## Stages

| # | Stage | Phase prompt(s) | Reviewable result |
|---|-------|-----------------|-------------------|
| 1 | Foundation & accessible UI shell | 01 | `npm run dev` shows responsive branded shell; unfinished routes labeled; lint/typecheck/build/unit tests pass |
| 2 | Database & security | 02 | Migrations on clean local Supabase; RLS + create/join/leave RPCs; integration tests incl. 20-way final-slot race |
| 3 | Authentication | 03 | Real register/confirm/sign-in/sign-out/reset with exact `@cpp.edu`; profile bootstrap |
| 4 | Profiles & avatars | 05 | Persistent profile edit (multi-sport skill map, bio, optional avatar); cross-user edits denied |
| 5 | Game creation & editing | 04, 06 | Create (incl. description, campus time, idempotent), organizer-only edit with version conflict |
| 6 | Discovery, filters, details | 07 | Public browse/search, six filters, cursor paging, details with organizer/roster/availability/status |
| 7 | Join/leave & capacity | 08 | Join/leave UI over DB functions; full/started states; concurrency tests |
| 8 | My Games | 09 | Upcoming joined/hosted games; cross-view consistency tests |
| 9 | Quality & Assignment 2 package | 12 (relevant) | Playwright at 375/768/1024/1440 + axe + keyboard; screenshots; source ZIP; setup README; implemented-vs-pending checklist |

**After Assignment 2:** messaging (phase 10), reporting/moderation (phase 11), remaining final acceptance (load, uptime, 5-student usability, real browser matrix, coverage) (phase 12), deployment (phase 13). These remain final-project requirements and are disclosed as pending.

## Prerequisites

- Docker Desktop running (required from Stage 2 for local Supabase), or an authorized free hosted Supabase dev project.
- Supabase CLI via project devDependency. Playwright browsers and Supabase Docker images are downloaded during setup.
- Local Git only; no remote unless requested. Vercel/SMTP/usability participants not needed for Assignment 2.

---

## Amendment — Git workflow, 2026-11-06

Replaces "Local Git only; no remote unless requested" under Prerequisites. Decided by the project owner (Cristian).

- The repository is on GitHub (`cristiangramada/bronco-pickup`, default branch `main`), with CI on pull requests.
- Each stage, fix or decision gets its own branch from the latest `main`, named `type/short-description` (e.g. `feat/stage-06-discovery`). Work is committed there, pushed, and proposed in a pull request; the owner reviews and merges.
- Commit messages and PR titles follow Conventional Commits (`type(scope): summary`). Full rules: `../CONTRIBUTING.md`. Earlier commits are left as they are.

---

## Amendment — team workflow and final-project stages, 2026-11-13

Decided by the project owner (Cristian). Adds to the Git workflow amendment above and replaces its "the owner reviews and merges".

- **Team:** three people, each running their own AI agent (Codex, Antigravity or Claude Code) on their own stages, from their own machine and Git identity. The stages run in sequence:
  1. Garrison (`Gibson74`): Stages 10–11.
  2. Jennifer (`jen-exe`): Stages 12–13.

  **Reassigned by the team on 2026-11-24:** Jennifer did Stage 10 and does Stage 11; Garrison does Stages 12–13. The current owners are in `docs/roadmap.md`.
  3. Cristian (`cristiangramada`, owner): Stage 14b, polish and the final package.

  Cristian's staging deploy (14a) runs early, alongside Stages 10–11, because Stage 13 needs a hosted app.
- **Agent rules:** `../AGENTS.md` is the single rulebook for every agent; `../CLAUDE.md` and `../GEMINI.md` point to it. Team setup: `onboarding.md`. Order and owners: `roadmap.md`.
- **Approval:** "one stage per approval" still holds, but the approver is the **stage's owner** (the person running the agent), not only the project owner.
  - Another teammate reviews the pull request.
  - The ruleset on `main` requires a pull request and passing `app` and `integration` checks; it does not require an approval.
  - Once CI passes, the PR's author merges it. Agents never merge.
- **Stage numbering continues** after Stage 9:

| # | Stage | Phase prompt | Reviewable result |
|---|-------|--------------|-------------------|
| 10 | Remove atmosphere | — (team decision) | Atmosphere gone from schema (new migration), filters, create/edit, details, seed, tests and docs; decision-log entry |
| 11 | Game-room messaging | 10 | FR-10: participant-only persisted messages, RLS-enforced, revoked on leave |
| 12 | Reporting & moderation | 11 | FR-12: real reports and an administrator review/removal path |
| 13 | Final acceptance | 12 (pending parts) | NFR-02 load, NFR-04 usability, NFR-09 browsers, NFR-10 coverage, message steps of NFR-01/05/06/08 |
| 14 | Deployment & final handoff | 13 | 14a staging early, 14b production; NFR-03 uptime, NFR-11 cost |
| — | Polish & final package | — | Optional polish items from the roadmap, a final full re-run of the checks, the final-project package |

- **Handoff names use the stage number:** `phase-handoffs/stage-NN.md` from `phase-handoffs/TEMPLATE.md`, even where a phase prompt says `phase-NN.md`.
