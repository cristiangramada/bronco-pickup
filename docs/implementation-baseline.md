# Bronco Pickup Implementation Baseline

Baseline date: November 5, 2026. Phase 00 establishes the implementation contracts for a customer-facing CPP pickup sports application. Original source artifacts remain unchanged. Product choices in decision-log.md are proposed implementation defaults, not instructor requirements or claims of team approval.

## Source inventory and interpretation

- ../Bronco_Pickup_Business_Plan.pdf: product purpose, team, core workflow, scope and three-sprint goals; PDF pages 3–5 govern delivery context.
- ../functional-requirements.md: authoritative FR-01 through FR-12 and NFR-01 through NFR-11 wording and acceptance thresholds.
- ../Bronco_Pickup_Project_and_Sprint_Backlogs.pdf: Sprint 1 foundation, Sprint 2 integrated core, Sprint 3 coordination/testing/deployment.
- ../bronco-pickup-high-level-uml-diagrams.pdf: visitor/student/organizer/administrator actors and create/discover/join flows, pages 1–4.
- ../bronco-pickup-software-architecture-specification.docx and ../bronco-pickup-software-architecture.svg: single managed full-stack app with four logical layers.
- ../BroncoPickup-UI.html: preferred visual vocabulary and interaction reference. ../Cristian-bronco-pickup-prototype.html: earlier storyboard.
- ../Bronco_Pickup_Test_Case_Specification.docx: UC-01–UC-12 and planned TC-01–TC-16. The output/documents copy is a duplicate deliverable, not a separate specification.
- ../implementation-prompts/: phase sequence 00–13. These are planning inputs, not executed application code.

No application package, lockfile, migration, Git repository or implemented backend was present at baseline inspection. The HTML files simulate authentication and persistence. Their sample identities, dates, counts and administrator switch must not become production authority.

## Requirement reconciliation

FR-05 requires description although the UML creation shorthand and architecture attribute list omit it. Include games.description. FR-02 requires multiple preferred sports and skill levels; do not reduce these to the prototype's global skill selector. Use relative test dates rather than hardcoded prototype dates. Visitors may discover games; protected writes require validated sessions. Preserve the separate administrator role without a browser role toggle.

## Application structure

Place the future application in app/ at the workspace root, keeping original artifacts and docs/ outside its source tree. Use one Next.js/TypeScript/Tailwind application, Supabase Auth/PostgreSQL and optional avatar Storage, hosted on Vercel. Do not create a separate backend service.

Presentation pages and components invoke application use cases. Application services resolve trusted sessions, validate commands and call typed repository ports. Pure domain modules own field, time, lifecycle and participation rules without importing React, Next.js or Supabase. Supabase adapters implement the ports; PostgreSQL constraints, RLS and transactions enforce invariants even when callers bypass the UI. Server composition supplies adapters to use cases.

- Identity/Profile: credentials and validated session in; session or permitted profile DTO out. Auth adapter and profile repository only.
- Discovery: filters/cursor and optional viewer in; public game cards/details and limited roster out. Read repository only.
- Game Management: authenticated create/edit command in; committed game out. Transactional game repository and domain validation.
- Participation: authenticated game ID in; committed membership and count out. Atomic join/leave repository; My Games query derives its results from the same records.
- Game Room: authenticated member and message command/cursor in; permitted message DTOs out. Membership-aware message repository.
- Moderation: report command or trusted administrator decision in; acknowledgment or review result out. Target visibility and role checks through protected repositories.

Database clients stay in adapters. Student requests use user-scoped credentials; service-role credentials never enter client bundles or replace ordinary authorization.

## Delivery milestones

Sprint 1, phases 00–04: baseline, UI foundation, secure database, real authentication and persistent create/read walking skeleton. Authentication moves earlier than the original backlog to secure this skeleton.

Sprint 2, phases 05–08: profiles, full creation/editing, discovery, joining/leaving and concurrency. Sprint 3, phases 09–13: My Games, messaging, moderation, acceptance and deployment.

Assignment 2 candidate: complete phases 01–09 plus focused responsive, persistence and authorization checks, then package source ZIP, screenshots and setup instructions. Phase 09 supplies the My Games page promised in the initial submission plan. Messaging/moderation may be identified as pending in this initial release; do not describe partial scope as completion of all project requirements. Deployment link is optional under the supplied assignment text. The full project retains all 12 FRs and 11 NFRs.

## Tools and test strategy

Proposed tool choices: Node.js supported LTS, npm with one package-lock.json, TypeScript, ESLint, Vitest with V8 coverage, Playwright and axe accessibility checks. Verify supported versions and compatibility from official documentation in phase 01 before installation. Use Supabase CLI with a local Docker-backed isolated Supabase stack for integration tests when available; alternatively use a dedicated team-authorized development project. Do not mix test and production data.

Apply migrations to a clean test database; seed controlled identities A organizer, B/C students and D administrator plus a signed-out visitor. Authenticate through actual Supabase sessions. Run RLS/API bypass tests, rollback/constraint tests and 20 distinct authenticated contenders synchronized on a final slot. Mocks support pure domain/unit tests only. Require at least 80% statement coverage individually for authentication, creation, filtering, participation, messaging and My Games. Record actual commands, environment, versions, results and evidence in handoffs.

Browser checks cover 375/768/1024/1440 widths, keyboard workflows and actual Chrome/Edge/Firefox/Safari. Additional suites verify 25-user latency, 20 full workflow runs, 30-minute demonstration health, five-student usability and service billing/quotas. These are future execution gates, not baseline passes.

## External dependencies

Hosted authentication/deployment needs the team's authorized Supabase/Vercel projects and secret configuration. Usability requires five real representative students; browser and uptime acceptance require actual executions. Current plan pricing, quotas and software versions are deliberately deferred to setup/deployment verification.

## Related contracts

See software-requirements-specification.md, use-case-specification.md, data-and-api-contracts.md, decision-log.md, requirements-traceability.md.
