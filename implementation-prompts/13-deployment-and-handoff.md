# Phase 13 Deployment demonstration and final handoff

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 3.

Prerequisites: Phase 12 is complete with its measured results and any pending external acceptance gates identified.

Requirement coverage: NFR-02, NFR-03, NFR-04, NFR-09, NFR-10, NFR-11; deployed verification of FR-01 through FR-12.

## Work to execute

Prepare and, where the user has authorized the necessary account actions, deploy the accepted application to the documented Vercel/Supabase environments.

1. Verify current official hosting-plan terms, quotas, and suitability before selecting services. Preserve the $0 class-project target and no-runtime-paid-AI constraint. Use available owned projects; do not buy services or create paid resources. If deployment authorization, credentials, or account selection are missing, finish the concrete release package and request only the missing action.
2. Configure isolated preview and production data/credentials, supported runtime, Auth callback/redirect URLs, publishable browser key, server-only secrets where actually needed, and least-privilege admin setup. Apply reviewed migrations safely with a recovery plan. Do not point untrusted previews at production data or run destructive test resets there.
3. Deploy from a reproducible passing build. Verify all functional workflows, authorization, message privacy, mobile accessibility, and direct links on the deployed environment. Recheck relevant performance with hosted conditions and free-plan usage; distinguish measured hosted results from local results.
4. Add lightweight operational checks and a runbook. During each scheduled 30-minute demo/test session, check HTTP health once per minute, require 100% success, and run the full primary workflow immediately before the demo. Record actual timestamps and outcomes, including checks at session start/end. Configure recurring monitoring only for a user-authorized schedule; supplying a script/runbook does not mean monitoring has run.
5. Inspect all hosted-service billing dashboards: $0 charges and measured usage within applicable current quotas at sprint end. Account for paused/inactive projects, email limits, storage, database, delivery traffic, and hosting usage. Document only backup/recovery capabilities actually available on the chosen plan, plus a tested application rollback and safe migration recovery approach.
6. Complete pending human usability and actual-browser verification with the team where available. Prepare the final three-account tennis demo: one student creates, two other students join, participants exchange a message, and all see the game correctly in My Games. Include reporting/moderation as an additional scenario.
7. Deliver setup/deployment/rollback instructions, environment inventory without secret values, seed/test procedures, architecture and data-model updates, final traceability and acceptance evidence, sprint demo guides, known limitations, and the course deliverables/AI-assisted-work acknowledgment required by the supplied project context.

Deliver a verified deployment URL when deployment succeeds, the final handoff package, and a clear list of any unresolved external gates. Do not claim a 30-minute uptime result, zero charges, usability completion, or deployment without direct evidence.

## Exit gate

The deployed MVP passes its smoke workflow; scheduled demo checks show 100% success; all required browser, usability, security, integrity, quality, and cost criteria have real evidence. A final demo and recovery procedure are repeatable by another team member. If account access or human evidence is unavailable, the release package is complete but deployment/final acceptance is explicitly blocked or pending.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-13.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
