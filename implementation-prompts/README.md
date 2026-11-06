# BroncoPickup phased implementation prompts

Run phases 00 through 13 in order. Each file is a complete prompt for a coding agent with access to this workspace. Phase 00 establishes contracts without code; phases 01–13 authorize implementation only when you choose to execute those prompts. This package itself contains prompts only and does not initialize or change the application.

Open a phase file and submit its full contents as the agent's task. In a new chat, attach this project folder and retain the docs produced by earlier phases. Do not run a later phase until its prerequisites and exit gates pass. A new agent should read the previous handoff and the shared contracts, not infer previous work from a chat summary. Phase numbers are execution order, not time estimates or additional course sprints.

## Source interpretation

The functional requirements define acceptance and scope. The architecture specification and SVG define the managed full-stack design and its four layers. The business plan and backlog supply the three-sprint delivery goals. The UML diagrams supply actor boundaries and create/discover/join flows. BroncoPickup-UI.html is the preferred visual/interaction reference because it covers more of the requirements; Cristian-bronco-pickup-prototype.html supplies earlier storyboard context. This reference precedence is a planning recommendation, not a claim that the sources declared an official precedence.

The folder initially contains eight source artifacts, not a production application. Both HTML files simulate backend behavior. Do not carry over simulated sign-in, an administrator demo toggle, browser-owned membership/capacity, exposed nonparticipant message history, hardcoded dates, sample identity counts, or success messages without persistence. The architecture's selected game attributes omit description, but FR-05 requires it. The profile model must support preferred sports and skill levels, beyond the prototype's single preferred-skill selector.

Phase 00 records decisions where sources leave details open: organizer membership and leaving, public/private fields, exact eligible domain, campus timezone, capacity bounds, lifecycle, message revocation, reporting integrity, and trusted administrator provisioning. Their proposed defaults are explicit so later phases do not silently make incompatible assumptions. Do not add these defaults as new official requirements without recording the distinction.

No current provider prices, quotas, or software versions are asserted by these prompts. The baseline stack comes from the supplied documents; executing agents verify current official versions and plan terms when setup/deployment requires them.

## Sequential phase index

### Sprint 1 Foundation and walking skeleton

- [Phase 00 Baseline requirements and implementation contracts](00-baseline-and-contracts.md)
- [Phase 01 Application foundation and accessible UI shell](01-foundation-and-ui-shell.md)
- [Phase 02 Database schema and security foundation](02-database-and-security.md)
- [Phase 03 Student authentication and session handling](03-authentication-and-sessions.md)
- [Phase 04 Persistent game request walking skeleton](04-walking-skeleton.md)

### Sprint 2 Integrated core experience

- [Phase 05 Student profiles and optional avatars](05-profiles-and-avatars.md)
- [Phase 06 Complete game creation and organizer editing](06-game-management.md)
- [Phase 07 Game discovery filtering and details](07-discovery-and-details.md)
- [Phase 08 Join leave and concurrent capacity protection](08-participation-and-capacity.md)

### Sprint 3 Coordination moderation acceptance and release

- [Phase 09 My Games and participation consistency](09-my-games.md)
- [Phase 10 Participant game room messaging](10-game-room-messaging.md)
- [Phase 11 Content reporting and administrator moderation](11-reporting-and-moderation.md)
- [Phase 12 Integrated quality and acceptance verification](12-quality-and-acceptance.md)
- [Phase 13 Deployment demonstration and final handoff](13-deployment-and-handoff.md)

## Milestone evidence

Sprint 1 ends after Phase 04: a real authenticated request crosses the UI, application/domain boundaries, and data adapter into PostgreSQL and reads back a persisted game. Limited real authentication moves into Sprint 1 to keep that skeleton secure; this refines the backlog ordering while preserving its milestone. Capacity primitives and database authorization are tested early in Phase 02 and integrated in Phase 08.

Sprint 2 ends after Phase 08: students register, manage profiles, create/edit, browse/filter, inspect details, and join/leave with database-enforced capacity. My Games data consistency is tested here; its full page follows in Sprint 3, matching the backlog.

Sprint 3 ends after Phase 13: participants message, My Games works, reporting/moderation is protected, and the tested application is deployed with evidence and handoff. Tests, accessibility, security, and cost checks begin earlier and accumulate; the final phase does not replace those checks.

## Exact final acceptance targets

- NFR-01: full primary workflow usable at 375, 768, 1024, and 1440 pixels.
- NFR-02: at 25 simultaneous users, at least 95% of game-list/details, My Games, join/leave, and message requests finish within 2 seconds; initial page loads within 3 seconds on documented simulated broadband.
- NFR-03: 100% successful once-per-minute health checks during each scheduled 30-minute demo/test session, plus a full workflow immediately beforehand.
- NFR-04: at least five representative students; at least 80% finish the specified workflow unassisted within 10 minutes; average ease-of-use at least 4/5.
- NFR-05: zero critical/serious automated accessibility findings, complete keyboard operation, labels/alt text, and WCAG 2.1 AA text contrast.
- NFR-06: all defined unauthorized/unauthenticated operation tests pass, including database/API bypass paths.
- NFR-07: exactly one of at least 20 simultaneous final-slot join requests succeeds, no overcapacity, and 100% cross-view agreement after successful joins/leaves.
- NFR-08: at least 20 consecutive primary-workflow runs using three test accounts without unhandled failures and with correct records.
- NFR-09: full workflow on actual latest stable Chrome, Edge, Firefox, and Safari available at final testing.
- NFR-10: build/typecheck/lint pass with zero errors; unit/integration tests pass; each listed critical module reaches at least 80% statement coverage.
- NFR-11: $0 charges across hosted services at each sprint end, usage within applicable current quotas, and no paid AI service required at runtime.

## External prerequisites and honest completion

Local development needs the supported runtime/package manager selected in Phase 01 and a reproducible isolated Supabase/PostgreSQL test environment. Hosted verification needs the team's authorized Supabase/Vercel accounts and configuration. Final acceptance also needs real browser access, at least five real student usability participants, and an actual scheduled demo session. Credentials belong in local/hosted secret configuration, never in prompts or handoff files.

An agent can prepare tests, release configuration, scripts, and study materials without all external access. It must leave unavailable evidence pending and must not fabricate a pass. The final deployment prompt requires account authorization before external provisioning/deployment; running earlier prompts does not create paid resources or publish the application.

## Source files

- [Functional requirements](../functional-requirements.md)
- [Architecture specification](../bronco-pickup-software-architecture-specification.docx)
- [Architecture diagram](../bronco-pickup-software-architecture.svg)
- [Business plan](../Bronco_Pickup_Business_Plan.pdf)
- [Project and sprint backlogs](../Bronco_Pickup_Project_and_Sprint_Backlogs.pdf)
- [High level UML diagrams](../bronco-pickup-high-level-uml-diagrams.pdf)
- [Preferred UI reference](../BroncoPickup-UI.html)
- [Earlier storyboard](../Cristian-bronco-pickup-prototype.html)
