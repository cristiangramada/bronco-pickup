# Progress Checklist

Status key: `[ ]` not started · `[~]` in progress · `[x]` done and validated (see handoff). Details live in `phase-handoffs/`.

## Assignment 2 stages

- [x] Stage 1 — Foundation & accessible UI shell (2026-11-05)
- [x] Stage 2 — Database & security (2026-11-05; password rule 8–72 confirmed as A09)
- [x] Stage 3 — Authentication (2026-11-05; approved by the owner; merged to `main` via PR #2, test fix via PR #3)
- [x] Stage 4 — Profiles & avatars (2026-11-05; approved by the owner; direct-upload gap accepted as A11; merged to `main` via PR #4)
- [x] Stage 5 — Game creation & editing (2026-11-06; approved by the owner; merged to `main` via PR #5)
- [x] Stage 6 — Discovery, filters, details (2026-11-06; approved by the owner; All levels rule A12; merged to `main` via PR #8)
- [x] Stage 7 — Join/leave & capacity (2026-11-06; approved by the owner; start-time lock fix; merged to `main` via PR #10)
- [x] Stage 8 — My Games (2026-11-07; approved by the owner; full page load on account change; merged to `main` via PR #12)
- [x] Stage 9 — Quality checks & Assignment 2 package (2026-11-08; approved by the owner; Discover icon redrawn and CI layout-check fix; merged to `main` via PR #13)
- [~] Assignment 2 submission package — built from `main` (2026-11-08): curated source ZIP and a screenshots PDF, no Git link (the repository stays private); capture-script fix via PR #15. Canvas upload by a team member: not recorded yet. Mark `[x]` with the date when submitted.

## Final project (after Assignment 2)

Order, owners and dependencies: [roadmap](roadmap.md). Agents' rules: [`AGENTS.md`](../AGENTS.md). Each stage's owner approves it; another teammate reviews its PR.

In order: Jennifer (Stages 10–11), then Garrison (Stages 12–13), then Cristian (14b, polish, package). Cristian's staging deploy (14a) runs alongside Jennifer's stages. Owners reassigned by the team on 2026-11-24.

- [x] Stage 10 — Remove atmosphere (2026-11-24; FR-04 filter and FR-05 create field; decision-log A13; Jennifer (`jen-exe`); merged to `main` via PR #17)
- [x] Stage 11 — Game-room messaging (2026-11-28; FR-10; phase prompt 10; 4-second polling, default-deny messages table; Jennifer (`jen-exe`); merged to `main` via PR #19)
- [x] Stage 14a — Staging deployment (2026-11-28; phase prompt 13, deployment parts; `https://bronco-pickup-staging.vercel.app`, hosted Supabase `bronco-pickup-staging`, Resend from `broncopickup.me` per decision-log A10; hosted workflow passed; open: cpp.edu files the emails as spam; runbook `deployment-runbook.md`) — Cristian (`cristiangramada`); merged to `main` via PR #20
- [x] Stage 12 — Reporting & moderation, including message reports (2026-11-28; FR-12; phase prompt 11; 247 database and 151 browser tests pass; validation fixes and tests by Cristian at Garrison's request; migration on staging and the report → remove flow checked there) — Garrison (`Gibson74`); merged to `main` via PR #21
- [x] Stage 13 — Final acceptance (phase prompt 12, the parts Stage 9 left pending) — Garrison (`Gibson74`), finished by Cristian (`cristiangramada`) with Garrison's agreement; whole team as usability participants (done 2026-12-10)
  - [x] Local part (2026-12-05, branch `feat/stage-13-acceptance`, PR pending): CI fix, NFR-10 messaging coverage (86.7% unit / 96.7% combined), NFR-08 20 consecutive three-account runs with messages and moderation, message steps of NFR-01/05/06, NFR-07 re-run
  - [x] NFR-02 load test on staging (runs 2026-12-05 and 2026-12-10): requests pass with staging functions in `pdx1`; page loads 29/30 within 3 s in runs 2 and 3, which passes under decision-log A17 (95%)
  - [x] NFR-04: out of scope for the final project (decision-log A16, 2026-12-10)
  - [x] NFR-09 browsers (decision-log A15, 2026-12-10): real Chrome and Edge pass locally; Safari on macOS and iPhone passes on staging; Firefox not tested
- [x] Stage 14b — Production deployment & final handoff (NFR-03 uptime, NFR-11 cost) — Cristian (`cristiangramada`); merged to `main` via PR #25 (2026-12-10)
  - [x] Production at `https://broncopickup.me` (2026-12-10): the staging environment under its own address (decision-log A18), functions in `pdx1`; checked from outside (DNS, HTTPS, `www` redirect, health, region, no secret in browser scripts)
  - [x] Three-account workflow on production, with report → dismiss and the `@cpp.edu`-only refusal (Cristian, Safari, 18:38–18:45)
  - [x] NFR-03 test session 1 (2026-12-10, 19:20–19:50 Pacific): 31/31 once-a-minute checks succeeded; workflow passed at 18:38–18:45. No live demo (the course switched to a recorded presentation)
  - [x] NFR-11 billing review (2026-12-10): $0 on every service, usage far inside the free plans
- [x] Polish: skipped (Cristian's decision, 2026-12-10). No application code changed after Stage 13, so the final full re-run is CI on `main` at `890d9a2` (after PR #25): both CI jobs passed on 2026-12-10: `app` (lint, typecheck, unit tests, build) and `integration` (database and browser tests), run 48711970201
- [~] Final-project package and submission — Cristian, with the team. Documents and the build script on `docs/final-package` (2026-12-10): charter, domain model and ER diagram, technical design with ten diagrams, test plan and results, build and deployment guide, release notes; package in `deliverables/final/` (one folder per course deliverable, source ZIP, README index). Mark `[x]` with the date when uploaded to Canvas

## Handoffs

- [Stage 1](phase-handoffs/stage-01.md) (+ decision review addendum)
- [Stage 2](phase-handoffs/stage-02.md)
- [Stage 3](phase-handoffs/stage-03.md)
- [Stage 4](phase-handoffs/stage-04.md)
- [Stage 5](phase-handoffs/stage-05.md)
- [Stage 6](phase-handoffs/stage-06.md)
- [Stage 7](phase-handoffs/stage-07.md)
- [Stage 8](phase-handoffs/stage-08.md)
- [Stage 9](phase-handoffs/stage-09.md)
- [Stage 10](phase-handoffs/stage-10.md)
- [Stage 11](phase-handoffs/stage-11.md)
- [Stage 12](phase-handoffs/stage-12.md)
- [Stage 14a](phase-handoffs/stage-14a.md) (staging deployment; runbook: [deployment-runbook.md](deployment-runbook.md))
- [Stage 13](phase-handoffs/stage-13.md) (final acceptance; addendum 2026-12-10)
- [Stage 14b](phase-handoffs/stage-14b.md) (production; runbook: [deployment-runbook.md](deployment-runbook.md))
- Next: the final package and submission (see the [roadmap](roadmap.md)). New handoffs use [`phase-handoffs/TEMPLATE.md`](phase-handoffs/TEMPLATE.md) and are named by stage number, not phase-prompt number.

Release status: [acceptance report](acceptance-report.md) · [implemented vs pending](implemented-vs-pending.md)
