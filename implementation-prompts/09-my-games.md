# Phase 09 My Games and participation consistency

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 3.

Prerequisites: Phases 00–08 are complete.

Requirement coverage: FR-11; NFR-01, NFR-05, NFR-06, NFR-07, NFR-10.

## Work to execute

Implement the signed-in student's upcoming My Games page.

1. Query the union of games organized by the current user and games they joined. Deduplicate organizer membership, include only eligible upcoming visible games under the baseline lifecycle policy, and derive the result from games/participations rather than storing a second schedule.
2. Implement upcoming and hosting views following BroncoPickup-UI.html. Sort deterministically in campus time, link to stable game details, and show truthful organizer/participation/capacity information. Add clear empty, loading, expired-session, and error states.
3. Invalidate or refresh user-specific queries after create, edit, join, leave, and eventual moderation actions. Scope server caches to identity or disable sensitive caching so account switches never leak a schedule.
4. Test created-versus-joined inclusion, organizer deduplication, immediate leave exclusion, edited start times, past/removed exclusion, unauthorized access, reload persistence, account switching, and agreement with details/discovery after mutations.

Deliver the complete My Games feature integrated with the existing use cases.

## Exit gate

Every relevant upcoming created/joined game appears once. Leaving removes a nonhosted game immediately after commit, and each student sees only their own schedule. My Games, game details, and committed participation data stay consistent.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-09.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
