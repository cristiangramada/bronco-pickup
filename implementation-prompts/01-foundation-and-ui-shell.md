# Phase 01 Application foundation and accessible UI shell

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 1.

Prerequisites: Phase 00 is complete.

Requirement coverage: NFR-01, NFR-05, NFR-09, NFR-10, NFR-11.

## Work to execute

Create the minimal reproducible application foundation using the Phase 00 contracts.

1. Scaffold one Next.js/TypeScript/Tailwind application in the agreed location without overwriting the supplied documents or prototypes. Inspect existing code before scaffolding. Select supported compatible versions from current official documentation, pin dependencies and a single package-manager lockfile, and record the required runtime version.
2. Establish presentation/application/domain/data boundaries and feature modules. Add browser-safe versus server-only Supabase configuration boundaries, environment-variable validation, a secrets-free environment example, and useful setup errors. Do not create hosted services automatically.
3. Translate the visual direction of BroncoPickup-UI.html into reusable layout, navigation, form, button, dialog, status, game-card, and feedback components. Use the earlier storyboard only for supplemental interaction context. Prepare routes for discovery, auth, details, create/edit, profile, My Games, and admin. Incomplete routes must say they are unavailable; do not present fake writes or simulated auth as real functionality.
4. Build semantic landmarks, keyboard navigation, skip link, focus-visible states, labelled fields, accessible dialogs, responsive desktop navigation and mobile navigation, and loading/error/empty-state conventions. Keep the green/gold identity while checking contrast. Use fixtures only in explicitly identified development previews.
5. Add lint/typecheck/build commands, a unit/component-test runner, and browser-test scaffolding. Add local CI configuration suitable for GitHub without creating a remote repository or external PR. Provide a health endpoint that reveals no secrets and separate liveness from database-readiness expectations.

Deliver the working shell, setup instructions, architecture-directory notes, and checks that future feature work can extend.

## Exit gate

A clean install starts the application; production build, lint, typecheck, and initial meaningful tests pass. Shared navigation and forms work by keyboard and at 375, 768, 1024, and 1440 pixels. No secrets, browser administrator switch, fabricated successful operations, or out-of-scope features are introduced.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-01.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
