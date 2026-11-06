# Phase 07 Game discovery filtering and details

## Working context

You are executing one phase of the BroncoPickup MVP. Implement only this phase and the small integration changes it requires. Do not automatically start the next phase. Inspect the current repository, applicable AGENTS.md instructions, and existing work before editing; preserve supplied source documents and unrelated changes.

Read implementation-prompts/README.md and the prior phase handoff in docs/phase-handoffs/ when present. Read the original functional-requirements.md for exact FR/NFR wording and the relevant parts of bronco-pickup-software-architecture-specification.docx. Supporting sources at the workspace root are Bronco_Pickup_Business_Plan.pdf, Bronco_Pickup_Project_and_Sprint_Backlogs.pdf, bronco-pickup-high-level-uml-diagrams.pdf, bronco-pickup-software-architecture.svg, BroncoPickup-UI.html, and Cristian-bronco-pickup-prototype.html. Read the specific supporting source needed to resolve this phase's behavior; do not treat prototype state or mock data as backend authority.

Follow the Phase 00 contracts and decision log. The baseline stack is one Next.js/TypeScript/Tailwind application on Vercel with Supabase Auth, PostgreSQL, RLS, optional avatar storage, and optional Realtime. Presentation handles UI; application code resolves sessions and orchestrates use cases; domain modules define rules; data adapters and database constraints/RLS/transactions enforce persistence and authorization. Avoid a separate backend service or microservices unless explicitly authorized.

Keep the MVP within FR-01–FR-12. Exclude permanent groups, friends/followers, feeds, reservations, calendar integration, push notifications, private direct messages, rankings, tournaments/leagues, native apps, and multi-university support. No paid AI runtime dependency. Never expose service-role credentials to the browser or use them to bypass authorization in ordinary student requests. Use isolated data for tests.

## Phase assignment

Delivery window: Sprint 2.

Prerequisites: Phases 00–06 are complete.

Requirement coverage: FR-03, FR-04, FR-07; NFR-01, NFR-02, NFR-05, NFR-06, NFR-09, NFR-10.

## Work to execute

Implement database-backed discovery and complete game details.

1. Browse upcoming active games with deterministic sorting and bounded pagination. Search title, sport, and location. Filter by sport, date, CPP location, skill level, atmosphere, and available capacity, including combined filters and a clear/reset action. Use shared baseline semantics for All levels and date ranges rather than inventing matching rules per screen.
2. Execute filtering, open-slot calculation, sorting, and pagination against committed database data. Availability filtering must happen before pagination. Validate query inputs, limit request sizes, and avoid loading every game into the browser. Make filters navigable through URL state and browser back/forward behavior.
3. Show title, description, sport, start time, location, expectations, organizer, safe participant roster, capacity, remaining spots, and derived full/past or stored removal state. Permit public detail fields only under the baseline policy; exclude private messages and account information at the query layer.
4. Handle loading, no matches, missing/inaccessible/removed games, query errors, stale availability, and direct deep links. Treat a displayed open slot as advisory until the join transaction commits.
5. Add representative future tennis, basketball, soccer, volleyball, and badminton fixtures where supported. Do not assume demo location labels guarantee access or facility availability.
6. Test each filter and combinations, search normalization, pagination boundaries, midnight/DST campus-date ranges, public privacy, exclusion of past/removed games, and detail-count agreement. Inspect query plans/index use with representative data and record an initial performance baseline.

Deliver the integrated discovery/details experience. Joining is wired in the next phase; do not fake a successful Join interaction.

## Exit gate

FR-03/04/07 work against persisted records and retain filters through navigation. Details never leak private messages/emails. Cards and details agree on committed capacity, and availability filtering returns correct results across page boundaries.

## Completion and handoff

Run the checks relevant to this phase and record exact commands and outcomes. Fix failures caused by your changes. Never substitute mocks for database concurrency/RLS evidence or report an unexecuted check as passing. If infrastructure, credentials, browser access, or human participation is missing, finish independent work, identify the specific missing prerequisite, and leave the affected gate pending.

Update docs/requirements-traceability.md and create docs/phase-handoffs/phase-07.md. Record delivered scope, files changed, actual routes/use cases/schema/RPC names, migrations applied and target environment, decisions/deviations, checks/results, pending work, and instructions for the next phase. Store no secret values. Update shared contracts when implementation changes them. Finish with a concise status and whether the next phase's prerequisites are satisfied. Do not claim the phase complete if its required gate has failed.
