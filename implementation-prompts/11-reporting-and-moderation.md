# Phase 11 Content reporting and administrator moderation

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 3.

Prerequisites: Phases 00–10 are complete.

Requirement coverage: FR-12; NFR-05, NFR-06, NFR-07, NFR-10.

## Work to execute

Implement real reporting and a protected administrator review queue.

1. Let authenticated students report a visible game or a message they are permitted to read, using a bounded reason and the real target ID. Set reporter identity on the trusted side, validate target type/existence/access, and make reports immutable to the reporter. Prevent target probing and expose only a minimal submission acknowledgment.
2. Implement administrator-only list/detail/review access and remove or dismiss actions. Obtain the role from a trusted server/database source, never from profile forms, query parameters, browser flags, or user-editable metadata. Remove any prototype administrator demo switch from executable application UI.
3. Apply explicit removal lifecycle changes and store resolution, actor, and time. Require confirmation for content removal in the admin UI, as the architecture specifies. Make repeated review/removal safe and handle another admin already resolving a report.
4. Hide removed games from discovery and My Games; deny ordinary access to their messages and further participation. Hide removed messages from student history while retaining authorized review evidence. Protect retained evidence from public or reporter reads. Make removal and competing joins/sends consistent with the established locking/authorization model.
5. Test reporting by authorized students, invalid or inaccessible targets, direct nonadmin queue reads/removals, role escalation, immutable reports, dismiss versus remove, repeated actions, and visibility after removal across all screens, API queries, and any live channels.

Deliver the report dialogs, protected moderation interface, and trusted administrator provisioning/runbook.

## Exit gate

FR-12 works end to end for games and messages. Only administrators can review and remove content. Reports and retained moderation evidence remain private; removed content disappears and loses ordinary-user access consistently.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-11.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
