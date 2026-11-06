# Phase 03 Student authentication and session handling

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 1.

Prerequisites: Phases 00–02 are complete.

Requirement coverage: FR-01; NFR-05, NFR-06, NFR-10.

## Work to execute

Implement real registration, sign-in, and sign-out using Supabase Auth and the agreed email/password and confirmation policy.

1. Replace simulated prototype auth with the supported server/browser Supabase session flow. Validate the exact approved email domain consistently at registration and at the trusted signup boundary. Explain that email-format eligibility is not university identity verification and does not implement official SSO.
2. Handle confirmation callbacks if configured, safe return URLs, session refresh/expiry, invalid credentials, duplicate registration behavior, and profile bootstrap retries. Never log passwords, tokens, or sensitive account data. Avoid open redirects and cached cross-user session data.
3. Resolve authenticated identity on the server for protected routes/actions; never trust a user ID or role from form fields, local state, or editable metadata. Preserve public discovery access agreed in Phase 00. Protect create/edit, profile editing, join/leave, messaging, reports, and My Games even before all screens are implemented.
4. Add accessible pending, inline error, confirmation, and signed-out states. Sign-out must clear user-specific client state; switching accounts must not reveal the previous student's data. Preserve an intended game link through sign-in safely.
5. Test registration, invalid/suffix-spoofed domains, login/logout, session persistence and expiry, confirmation behavior, unauthenticated requests made directly to protected server operations, and student attempts to access admin routes.

Deliver working auth UI and trusted session helpers, integrated with the shell and profile bootstrap.

## Exit gate

FR-01 works against the test Auth backend. Authentication survives a normal refresh, expires safely, and cannot be bypassed by changing browser state. Invalid-domain signup through direct backend access is rejected. Tests distinguish email-confirmation configuration from identity verification.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-03.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
