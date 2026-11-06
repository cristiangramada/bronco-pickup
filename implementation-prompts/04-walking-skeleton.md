# Phase 04 Persistent game request walking skeleton

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 1.

Prerequisites: Phases 00–03 are complete.

Requirement coverage: Initial FR-05 and FR-07 slice; NFR-06, NFR-07, NFR-10.

## Work to execute

Deliver the Sprint 1 vertical slice: a signed-in student submits a minimal but valid game form, the request crosses the application/domain/data layers, and the saved game is read back from PostgreSQL.

1. Reuse the agreed create-game contract and database transaction. Collect all required game fields using simple controls or explicit valid defaults. Set organizer identity from the session and create the organizer participation atomically. Do not create a competing temporary schema or a public unauthenticated write endpoint.
2. Add input validation and stable error mapping. Show persistence confirmation only after commit. On failure, preserve input, show a useful retryable error, and prevent duplicate submissions from creating duplicate games.
3. Read the persisted game through its stable URL after navigation and refresh. Use persisted values, organizer, capacity, and actual participation data. The full discovery and My Games screens remain later work.
4. Add an integration test proving UI/application/database traversal and a negative test for spoofed ownership. Demonstrate that failed creation leaves neither an orphan game nor an orphan organizer membership.
5. Prepare the Sprint 1 demo checklist and record health and service-usage evidence available for this sprint. Label missing hosted dashboards or deployment access as pending.

Deliver a demonstrable, secure walking skeleton and update the traceability checklist without claiming the full create/edit feature is finished.

## Exit gate

The game and organizer membership survive refresh and a new session. Invalid, unauthorized, or failed requests do not produce partial records. Build/lint/typecheck and relevant integration tests pass. Sprint 1 has a repeatable demo showing a genuine interface-to-database request.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-04.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
