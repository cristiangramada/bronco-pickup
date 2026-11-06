# Phase 05 Student profiles and optional avatars

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 2.

Prerequisites: Phases 00–04 are complete.

Requirement coverage: FR-02; NFR-01, NFR-05, NFR-06, NFR-10.

## Work to execute

Implement profile viewing and editing using persisted profile data.

1. Support display name, short biography, preferred sports, and skill levels according to the agreed model. Preserve the requirement's plural skill levels rather than silently reducing it to the prototype's single global selection. Keep role and authentication email outside editable profile fields.
2. Implement the optional avatar upload capability with Supabase Storage ownership policies, agreed file types and size limits, safe object paths, fallback initials, meaningful alternative text, and replacement/removal cleanup behavior. Validate uploads at a trusted boundary; browser accept attributes alone are insufficient.
3. Separate safe public participant/profile display data from private account fields. Ensure display-name/avatar updates appear consistently in game details and messages without rewriting authorship identity.
4. Handle loading, validation, pending saves, failed uploads, partial failures, and successful persistence across reload. Do not show invented counts for games played/hosted; omit counts until backed by a defined query.
5. Test self-edit, persisted preferences, optional-avatar fallback and upload, nonowner edits via direct API calls, role escalation, storage cross-user access, and keyboard/mobile operation.

Deliver the complete profile feature integrated with real authentication and secure storage.

## Exit gate

Profile edits and supported avatars persist correctly. Students cannot edit another profile, replace another avatar, modify role, or expose private account data. The profile screen has labelled inputs, clear feedback, and responsive keyboard-usable controls.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-05.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
