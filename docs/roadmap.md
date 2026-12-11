# Bronco Pickup — roadmap

Last updated: 2026-12-10 (Stage 14b: production at `https://broncopickup.me`, decision-log A18; NFR-03 and NFR-11 pass. Stage 13 done: NFR-02 per A17, NFR-09 per A15, NFR-04 out of scope per A16. Cristian is finishing the project alone). Every stage updates this file when it starts (status → in progress, branch) and when its PR merges (status → done, PR number).

Final-project deadline: **TBD** (add it here when known).

## Order

The team works in sequence: Jennifer first, then Garrison, then Cristian finishes. Hosting setup (14a) runs early, alongside Jennifer's stages.

```
JENNIFER (first)             GARRISON (second)                 CRISTIAN (last)
──────────────────────────   ───────────────────────────────   ─────────────────────────────
Stage 10  Remove atmosphere  Stage 12  Reporting & moderation  Stage 14b Production deploy
          (done, PR #17)               (done, PR #21)
Stage 11  Messaging (done)   Stage 13  Final acceptance                  + final handoff
                                       (done; finished by Cristian)
                                                               Polish
                                                               Final package + submission
          ▲
CRISTIAN, early: Stage 14a  Staging deploy (done, PR #20; Stage 13 needs a hosted app)
```

- **Stage 10 goes first.** It changes the schema, forms, filters and tests that every later stage builds on.
- **Stage 12 comes after Stage 11.** FR-12 includes reporting messages, so moderation needs messaging on `main` first. Building it second lets Garrison do all of FR-12 at once.
- **Stage 14a, the staging deploy, comes early.** Final acceptance (Stage 13) measures load on the hosted app, and Stage 14b measures uptime. 14a is mostly accounts and settings, so it barely touches the code Jennifer is changing.
- **After polish, re-run the full checks once.** Changes made after acceptance can invalidate its results; CI covers most of it.

## Items

| Stage | Item | Owner | Status | Depends on | Task description |
|---|---|---|---|---|---|
| 10 | Remove atmosphere (FR-04 filter, FR-05 create field) | Jennifer (`jen-exe`) | done (PR #17) | — | Team decision 2026-11-08, decision-log A13. New migration, form/filter/details/card removal, seed, tests and docs. Handoff: `docs/phase-handoffs/stage-10.md`. |
| 11 | Game-room messaging (FR-10) | Jennifer (`jen-exe`) | done (PR #19) | 10 | `implementation-prompts/10-game-room-messaging.md`. Handoff: `docs/phase-handoffs/stage-11.md`. |
| 14a | Staging deployment | Cristian (`cristiangramada`) | done (PR #20) | hosted accounts | `implementation-prompts/13-deployment-and-handoff.md`, deployment parts. Staging: `https://bronco-pickup-staging.vercel.app` (hosted Supabase `bronco-pickup-staging`, Vercel Hobby, Resend from `broncopickup.me`). Handoff: `docs/phase-handoffs/stage-14a.md`; runbook: `docs/deployment-runbook.md`. Open: cpp.edu files the emails as spam. |
| 12 | Reporting and moderation (FR-12), including message reports | Garrison (`Gibson74`) | done (PR #21; validation fixes and tests by Cristian) | 11 | `implementation-prompts/11-reporting-and-moderation.md`. Handoff: `docs/phase-handoffs/stage-12.md`. |
| 13 | Final acceptance (what Stage 9 left pending) | Garrison (`Gibson74`), finished by Cristian (`cristiangramada`) with Garrison's agreement | done (PR #23 and the closing PR from `docs/stage-13-finish`); NFR-02 passed per decision-log A17, NFR-09 per A15, NFR-04 out of scope per A16 | 12, 14a | `implementation-prompts/12-quality-and-acceptance.md`: <ul><li>NFR-02 load test (25 simulated users, scripted);</li><li>NFR-09 real Chrome/Edge/Firefox/Safari and phones;</li><li>NFR-10 messaging coverage;</li><li>the message steps of NFR-01/05/06/08.</li></ul>Done locally 2026-12-05: NFR-10 coverage, NFR-08 20 three-account runs, message steps of NFR-01/05/06, NFR-07 re-run. NFR-02 on staging: requests pass, 1 of 30 page loads over 3 s (open); staging functions moved to `pdx1`. Handoff: `docs/phase-handoffs/stage-13.md`; results: `docs/acceptance-report.md`. |
| 14b | Production deployment and final handoff | Cristian (`cristiangramada`) | in progress (branch `docs/stage-14b-production`, PR pending) | 13 | `implementation-prompts/13-deployment-and-handoff.md`: NFR-03 uptime, NFR-11 cost, final handoff. Production: `https://broncopickup.me`, the staging environment under its own address (decision-log A18), functions in `pdx1`. Handoff: `docs/phase-handoffs/stage-14b.md`. No live demo: the course switched to a recorded presentation, so the NFR-03 test session is the record. |
| — | Polish | Cristian (`cristiangramada`) | not started | 13 | The optional items below, plus anything the acceptance results turn up. Re-run the full checks afterwards. |
| — | Final-project package and submission | Cristian, with the team | not started | everything above | Like the Assignment 2 package, plus the hosted link. |

### Optional polish

| Item | Notes |
|---|---|
| Game cancellation | Decision A05 left it out of the initial release. |
| Tell participants when a joined game is edited | Today they see the "Updated" note only when they open the game. |
| Quick filter changes add several Back-button entries | Discovery history behavior. |
| Accent-insensitive search | Search is accent-sensitive today. |
| `npm audit` dev-tooling advisories | 8 moderate, dev dependencies only. |

## Decisions needed

- **Deadline:** the final-project due date, so the order above can get dates.
- **Hosted accounts for Stage 14:** Cristian creates and holds the Supabase, Vercel and email-domain accounts. Hosted secrets are never committed; they live in each service's dashboard. Staging accounts exist since 2026-11-28; since 2026-12-10 the same environment is production at `broncopickup.me` (decision-log A18; inventory in `docs/deployment-runbook.md`).
- **After each merge that adds a migration:** push it to the hosted project (staging and production are one, A18) (`npx supabase db push --remote`) and check the Vercel deploy wasn't blocked (Hobby plan: only Cristian's commits deploy automatically). Done for Stage 12 on 2026-11-28.

## Done (Assignment 2 initial release)

| Stage | Delivered | PR |
|---|---|---|
| 1 | Next.js app shell, accessible responsive layout | committed before the PR workflow |
| 2 | Database, row-level security, join/leave functions, 20-way race tests | committed before the PR workflow |
| 3 | Register, confirm, sign in, sign out, reset (exact `@cpp.edu`) | #2, #3 |
| 4 | Profiles and avatars | #4 |
| 5 | Create and edit games | #5 |
| 6 | Discovery, search, six filters, game details | #8 |
| 7 | Join and leave with capacity enforced by the database | #10 |
| 8 | My Games (upcoming and hosting) | #12 |
| 9 | Quality pass, Stage 8 fixes, Assignment 2 package | #13, #14, #15 |

Details: `docs/phase-handoffs/stage-01.md` … `stage-09.md`. What works and what's pending: `docs/implemented-vs-pending.md`.
