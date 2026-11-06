# Phase 08 Join leave and concurrent capacity protection

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 2.

Prerequisites: Phases 00–07 are complete; the Phase 02 atomic primitives and database tests pass.

Requirement coverage: FR-08, FR-09; supports FR-07, FR-11; NFR-06, NFR-07, NFR-10.

## Work to execute

Integrate and harden join/leave across the application and database layers.

1. Invoke the existing transactional primitives from authenticated use cases and accessible details-page controls. Re-check active status, future start, existing membership, committed count, and capacity in the transaction; trust no browser counts or submitted user IDs.
2. Make retries/duplicate clicks safe and distinguish already joined, full, event started, removed, forbidden, and transient failure results. Refresh roster, availability, discovery cards, and any user-specific participation projection after commit. Avoid showing speculative membership as confirmed.
3. Allow a student to leave their own membership only before the event under the baseline organizer rule. Ensure leaving immediately changes message permission in the database even though messaging UI arrives later. Re-check direct mutation and RPC grants for bypass paths.
4. Run at least 20 simultaneous join requests from distinct eligible authenticated students for one remaining position. Exactly one succeeds, no count exceeds max_players, and unsuccessful calls return meaningful outcomes. Also test duplicate concurrent joins, join versus leave, join versus capacity reduction, removal/start-time races, organizer counting, and unauthorized membership manipulation.
5. Assert after every successful join/leave in integration tests that the roster, availability, and query-derived My Games result agree. Test the My Games data projection now without requiring its final page.
6. Prepare the Sprint 2 demo: register, profile, create, discover/filter, view, join, and leave. Record service costs/usage evidence available for the sprint.

Deliver reliable participation UI and measured database concurrency evidence.

## Exit gate

All FR-08/09 authorization, boundary, duplicate, and race tests pass. Exactly one of the final-slot contenders succeeds; roster, capacity, and My Games projection agree in 100% of successful join/leave integration cases. The integrated Sprint 2 demo works using separate accounts.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-08.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
