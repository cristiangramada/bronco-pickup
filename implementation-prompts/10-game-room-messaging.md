# Phase 10 Participant game room messaging

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 3.

Prerequisites: Phases 00–09 are complete.

Requirement coverage: FR-10; NFR-02, NFR-05, NFR-06, NFR-07, NFR-10.

## Work to execute

Implement a persisted participant-only discussion area within game details.

1. Allow current participants, including the organizer membership, to read and send messages. Resolve author from the session, validate nonempty bounded text, paginate message history, use stable IDs/order, and render plain safe text. Do not automatically create a message on game creation unless the baseline explicitly calls for it.
2. Enforce read and write membership in RLS and application logic. A visitor/nonparticipant must not receive message bodies in HTML, API responses, initial page data, cache entries, or subscriptions. Leaving revokes message access, and removed games/messages follow the baseline visibility policy. Preserve the agreed administrator review path without exposing the admin queue.
3. Provide loading, pending send, failure/retry, duplicate-send protection, empty history, focus, and accessible update states. Messages must survive navigation and reload and appear to another signed-in participant without a full-page reload.
4. Use Supabase Realtime only if within project scope/quotas; otherwise use documented bounded polling. Persisted reads remain authoritative. Realtime subscriptions must be participant scoped, cleaned up on leave/logout/navigation, and must not retain delivery rights after membership revocation. Test this explicitly if Realtime is enabled.
5. Test two-participant exchange, organizer access, nonparticipant direct API access, departed-user reads/writes/delivery, safe rendering, pagination, send failure, reconnection/reconciliation, removed-content exclusion, and use within the full three-account workflow.

Deliver the game room and its secured delivery mechanism. Add the message-report affordance only when it can call the real reporting feature in Phase 11; do not simulate submitted reports.

## Exit gate

Participants exchange persisted messages and nonparticipants cannot obtain their bodies through any exposed path. Access revocation works after leave/logout/removal, and retries or reconciliation do not duplicate messages.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-10.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
