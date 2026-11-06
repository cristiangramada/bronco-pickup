# Phase 06 Complete game creation and organizer editing

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 2.

Prerequisites: Phases 00–05 are complete.

Requirement coverage: FR-05, FR-06; supports FR-07, FR-09; NFR-05, NFR-06, NFR-07, NFR-10.

## Work to execute

Expand the walking skeleton into the complete organizer experience without duplicating its data paths.

1. Implement create and edit forms for title, sport, description, date/time, campus location, skill level, atmosphere, and maximum players. Use the baseline's shared vocabulary and bounds. Include a location notice explaining that a meeting point does not reserve a facility.
2. Validate on client and trusted server/database boundaries. Normalize starts_at to UTC, use America/Los_Angeles consistently for campus scheduling, reject past events, and handle ambiguous or nonexistent daylight-saving times explicitly. Avoid hardcoded prototype dates.
3. Preserve ownership and organizer membership. Creation must be atomic and count the organizer once. Restrict edits to the organizer under the agreed policy; do not add administrator editing unless the baseline explicitly authorizes it.
4. Apply capacity reductions through the same locking protocol as joins. Reject reductions below committed attendance and prevent stale form submissions from silently overwriting incompatible changes. Keep organizer, ownership, and moderation status out of client-editable fields. Respect removed and post-start rules.
5. Add publish/update confirmation, preserved draft input on errors, sensible focus movement, and navigation to saved details. Distinguish the form's Cancel button from an event-cancellation feature.
6. Test valid creation/editing, every required field, spoofed organizer IDs, nonowner edits, time boundaries, capacity invalidation, rollback, and edit/join races. Update the create-game activity-flow traceability.

Deliver fully persisted organizer management with accessible validation and consistent domain rules.

## Exit gate

An organizer creates and edits all required fields. Other students cannot edit it through UI, server, or database APIs. Invalid capacity/time changes fail without corrupting data, and every successful creation has exactly one organizer membership.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-06.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
