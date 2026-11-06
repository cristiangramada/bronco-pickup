# Phase 02 Database schema and security foundation

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 1.

Prerequisites: Phases 00–01 are complete; an isolated local/test Supabase environment is available or its setup is documented as blocked.

Requirement coverage: FR-01, FR-02, FR-05, FR-08, FR-09, FR-10, FR-11, FR-12; NFR-06, NFR-07, NFR-10.

## Work to execute

Implement versioned database migrations, generated database types, secure adapters, and a repeatable isolated test database.

1. Create profiles, games, participations, messages, and reports from the contracts. Include description, timestamps, foreign keys, valid-value/length/capacity constraints, appropriate indexes, and uniqueness on (game_id, user_id). Enforce report-target integrity and retain enough content lifecycle information for moderation. Do not use an unchecked polymorphic target ID.
2. Enable RLS and least-privilege grants on every exposed table and protect storage objects. Distinguish anonymous public reads, authenticated ownership, current-participant messaging, and administrator review. Do not expose account emails, private messages, report queues, or private profile fields in public views, joins, or generated endpoints.
3. Provision default student profiles from trusted Auth identity. Reject disallowed registration domains through a server/database/Auth-supported control, not only the browser form. Prevent profile inserts/updates or editable Auth metadata from elevating role; define a trusted, documented administrator provisioning path. Avoid recursive RLS role lookups.
4. Establish the transactional write paths for create-with-organizer-membership, join, leave, and capacity-changing edits. Use a shared locking protocol on the target game row, derive identity from auth.uid(), prevent direct table mutations from bypassing the invariant, and return stable conflict/forbidden/validation outcomes. Secure any privileged function's search path and EXECUTE grants. Never expose an unrestricted service-role execution path.
5. Default-deny future messaging/moderation endpoints until their policy paths are complete. For any implemented database command, test authorization now. Add local-only representative accounts and time-relative fixtures; distinguish them from real students and protect resets from targeting production.
6. Test migrations from an empty database, foreign keys, uniqueness, profile bootstrap, role escalation, anonymous/nonowner access, direct REST/RPC bypass attempts, and the final-slot race using at least 20 distinct authenticated eligible students and one remaining position. Exactly one join succeeds. Test capacity edits racing joins as well.

Deliver migrations, schema/types, RLS/grants, initial transactional primitives, database test commands, and a secure environment/administrator setup guide. These primitives are integrated into the UI in later phases.

## Exit gate

The database can be rebuilt from migrations in isolation. RLS tests use actual anonymous/student/admin identities, with privileged setup credentials separated from assertions. Direct inserts/updates cannot bypass ownership or capacity. The final-slot race passes against real PostgreSQL; missing infrastructure is recorded as unverified, never treated as a pass.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-02.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
