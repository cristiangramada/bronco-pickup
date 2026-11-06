# Phase 00 Baseline requirements and implementation contracts

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 1.

Prerequisites: None. Inspect the supplied workspace first.

Requirement coverage: FR-01 through FR-12; NFR-01 through NFR-11.

## Work to execute

Produce the implementation baseline and decisions only. Do not generate application code, SQL, configuration, or dependency files in this phase.

1. Inventory the source files and any implementation added since these prompts were authored. Reconcile requirements, architecture, UML, backlogs, and both HTML prototypes. Preserve the three-sprint goals while using the finer execution sequence in this folder.
2. Document presentation, application, domain, and data/integration boundaries for a single Next.js application. Identify the Identity/Profile, Discovery, Game Management, Participation, Game Room, and Moderation modules, their inputs/outputs, and their dependency direction. Keep database access behind typed adapters; keep domain validation independent of UI/framework details.
3. Define the entity model, relationship diagram, route inventory, use-case contracts, validation rules, response/error categories, and actor/operation authorization matrix. Include games.description, which FR-05 requires even though the architecture's selected attributes omit it. Specify safe profile fields for rosters separately from private account data.
4. Resolve and record the decisions below as explicit proposed defaults unless later user instructions override them: exact @cpp.edu domain after normalization, no official SSO; public discovery/details with a limited public roster; private account email, messages, reports, and My Games; organizer membership created atomically with the game and counted once toward capacity; organizer cannot leave their own active game in the MVP; capacity reductions use the same game-row lock as joins; UTC storage and America/Los_Angeles input/display, including daylight-saving handling; active/removed stored lifecycle with full and past derived from committed data/time; no cancellation feature unless separately authorized. Default prototype capacity bounds 2–30 are a product choice, not a stated requirement; document them along with field-length/upload limits and valid sports/locations/skill/atmosphere values. Treat location names as supplied demo labels pending campus validation, with no facility guarantee.
5. Define session refresh and email-confirmation behavior, profile bootstrap failure recovery, membership-based message access (including losing access after leaving), reporting target visibility, removal effects, administrator provisioning, and allowed post-start reads versus prohibited join/leave operations. Design authorization to fail closed on removed games.
6. Create an FR/NFR traceability checklist mapping each requirement to implementation phases and evidence. Define a reproducible local-test strategy with real PostgreSQL/RLS and authenticated sessions, an 80% critical-module statement-coverage target, and a test matrix for three accounts plus an administrator. Identify tool/runtime choices without installing them.

Deliver docs/implementation-baseline.md, docs/data-and-api-contracts.md, docs/requirements-traceability.md, and docs/decision-log.md. Contracts should be detailed enough for the next phase to implement without inventing ownership, capacity, privacy, or time rules.

## Exit gate

All 12 functional and 11 nonfunctional requirements are mapped. Architecture boundaries, schema, authorization, event lifecycle, organizer capacity, campus time handling, and source conflicts have explicit decisions. The plan fits the existing three sprints and excludes the stated future features. No implementation code has been generated.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-00.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
