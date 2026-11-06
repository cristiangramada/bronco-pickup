# Phase 12 Integrated quality and acceptance verification

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 3.

Prerequisites: Phases 00–11 are complete.

Requirement coverage: FR-01 through FR-12; NFR-01 through NFR-11.

## Work to execute

Verify the integrated MVP against every supplied acceptance criterion, fix failures, and produce evidence rather than estimated compliance.

1. Reconcile all FR/NFR traceability entries to real tests and results. Run build, typecheck, lint, unit/integration suites, real RLS tests, and browser workflows. Critical authentication, game creation, filtering, participation, messaging, and My Games modules must each achieve at least 80% statement coverage with meaningful assertions.
2. Run create/discover/join/message/My Games at least 20 consecutive times using three test accounts, with correct game, participant, and message records and no unhandled failures. Include logout/account switches and the administrator reporting/removal flow. Re-run the 20-contender final-slot race and cross-view consistency checks.
3. Exercise the entire workflow at 375, 768, 1024, and 1440 pixels, with no unintended horizontal scrolling, overlap, or clipped controls. Require zero critical/serious automated accessibility findings; verify keyboard-only operation, labels, image alternatives, focus, and WCAG 2.1 AA contrast.
4. Test the complete workflow on the latest stable Chrome, Edge, Firefox, and Safari available at execution time. Record actual versions and platforms. WebKit automation alone does not prove Safari compatibility; record any unavailable real-browser test as pending.
5. Under 25 simultaneous authenticated users with representative data, measure game-list, details, My Games, join/leave, and message requests: at least 95% within 2 seconds. Measure initial page loads within 3 seconds on a documented simulated broadband connection. Report endpoint-level percentiles, environment, dataset, duration, and limitations; avoid making one aggregate result hide a slow endpoint.
6. Prepare a moderated usability study with at least five representative students: at least 80% complete create-or-find, join, send, and find under My Games without help within 10 minutes; average ease-of-use at least 4/5. Prepare script and recording sheet, run only with real available participants, and never invent feedback or substitute AI users. If participants are unavailable, finish independent checks and leave this gate pending.
7. Inspect cache isolation, direct API bypasses, role and upload controls, unsafe rendering, auth expiry, and secret handling. Fix scoped defects and rerun affected tests. Review service quotas/cost evidence available for the sprint; deployment uptime and actual hosted billing verification finish in Phase 13.

Deliver docs/acceptance-report.md with measured pass/fail/pending status, reproducible commands, artifacts, residual defects, and a release recommendation. Do not call the release ready while a required criterion lacks evidence.

## Exit gate

Every executable local criterion has measured evidence and failures are resolved or explicitly block release. Human study and unavailable browsers/services remain clearly pending until real evidence exists. No fabricated usability, billing, uptime, browser, or performance results are reported.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-12.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
