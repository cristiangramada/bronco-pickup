# Bronco Pickup — Project Charter

CS 4800.02 Software Engineering · Cal Poly Pomona · Fall 2026 · Final-project package, 2026-12-10

This charter collects the project's purpose, scope, team, plan and constraints in one place. It was written at the end of the project for the final package, from the documents the team made along the way: the Business Plan (in-class Exercise 1), the Project and Sprint Backlogs (Exercise 2), the requirements (Exercise 3), the roadmap and the decision log. Where the project changed from the original plan, the charter says what changed and where it was decided.

## 1. Project summary

| | |
|---|---|
| Project | Bronco Pickup |
| What it is | A responsive web app where Cal Poly Pomona students create, find and join pickup sports games on campus, talk in a game room, and see their upcoming games in one place |
| Course | CS 4800.02 Software Engineering, Fall 2026 |
| Team | Jennifer Garcia (`jen-exe`), Garrison Gibson (`Gibson74`), Cristian Gramada (`cristiangramada`, repository owner) |
| Hosted app | `https://broncopickup.me` |
| Source | Private GitHub repository `cristiangramada/bronco-pickup`; the source ZIP is in this package |
| Budget | $0 (free plans only; NFR-11) |

## 2. Purpose and business case

Students who want to play tennis, basketball, soccer or another sport often can't find enough available players, and organizing one game takes several disconnected tools: a post somewhere, a group chat, and someone keeping track of who is coming. Existing options each fall short: social media posts are hard to search, Discord and GroupMe need you to already know the group, Meetup isn't campus-focused, and intramurals and clubs are more formal than a pickup game (Business Plan, section 3).

Bronco Pickup puts the whole workflow in one place: **create a game → find it → join it → coordinate → play**. It is a class-project minimum viable product for one campus, not a social network.

## 3. Objectives and success criteria

| Objective | Measure of success | Result |
|---|---|---|
| Deliver the primary workflow end to end | A student creates a tennis game, two other students join it, they exchange a message, and the game appears in each student's My Games (Business Plan 1.3; NFR-08) | Passed: 20 consecutive automated three-account runs (Stage 13), and manually on production (2026-12-10) |
| Implement the functional requirements | FR-01 to FR-12 (`functional-requirements.md`) | All 12 implemented and tested (see the Test Plan and Results) |
| Meet the measurable quality requirements | NFR-01 to NFR-11 verification criteria | Met, with three documented scope decisions: NFR-02 page loads judged at 95% (decision-log A17), NFR-09 without Firefox (A15), NFR-04 out of scope (A16) |
| Keep the cost at $0 | All hosted services on free plans, no paid AI at runtime (NFR-11) | $0 on every service, reviewed 2026-12-10 |
| Deploy a stable hosted app | A public address and a 30-minute availability check (NFR-03) | `https://broncopickup.me`; 31/31 checks passed on 2026-12-10 |

## 4. Scope

**In scope** (the MVP from the Business Plan and FR-01 to FR-12):

- Accounts for addresses ending exactly in `@cpp.edu`, with email confirmation, sign-in, sign-out and password reset (FR-01).
- Student profiles: name, short bio, preferred sports with a skill level each, optional photo (FR-02).
- Discovery of upcoming games with search and filters for sport, date, location, skill level and open spots (FR-03, FR-04).
- Creating and editing games, and full game details (FR-05 to FR-07).
- Joining and leaving games, with capacity enforced even when many students join at once (FR-08, FR-09).
- A participant-only game room with saved messages (FR-10).
- My Games: the student's upcoming hosted and joined games (FR-11).
- Reporting games and messages, and an administrator review queue to dismiss reports or remove content (FR-12).

**Out of scope** (Business Plan "Scope Boundaries"; requirements "Scope Boundary"):

- Official university single sign-on, permanent groups, friends and followers, activity feeds.
- Facility reservations or any guarantee that a court or field is free.
- Calendar integration and push notifications.
- Private direct messages, rankings, tournaments and leagues.
- Native mobile apps and other universities.

**Scope changes during the project** (all recorded in `docs/decision-log.md`):

| Decision | Change |
|---|---|
| A05 (2026-11-05) | Game cancellation stays out of the release |
| A13 (2026-11-08, applied 2026-11-24) | The "atmosphere" field (casual/competitive) was removed from games and filters; FR-04 and FR-05 lose that attribute |
| A16 (2026-12-10) | No usability study in the final project; NFR-04 is out of scope (an earlier plan, A14, was a study with the three team members) |
| A15, A17, A18 (2026-12-10) | NFR-09 judged on Chrome, Edge and Safari; NFR-02 page loads judged at 95% within 3 s; production reuses the staging environment |

## 5. Deliverables

| # | Deliverable (course list) | Where in this package |
|---|---|---|
| 1 | Project Charter | this document |
| 2 | Functional / Requirement Specification: use cases, activity diagrams, domain model / ER diagram | Requirements Specification; original UML diagrams (Exercise 4) |
| 3 | Technical / Design Specification: deployment, architecture, components, class/type relationships, sequence diagrams | Technical Design Specification; original architecture specification (Exercise 5) |
| 4 | Test Case Specification: strategy, plan, traceability matrix, test cases, results summary | Test Plan and Results; original Test Case Specification (Exercise 8); acceptance report |
| 5 | Project source code | source ZIP |
| 6 | Build and deployment instructions | Build and Deployment Guide |
| 7 | Release notes | Release Notes |

## 6. Team, roles and responsibilities

The Business Plan shares the course roles (Project Manager, Business Analyst, Developer, Quality Assurance) among all three members, with a primary owner per piece of work. Each member ran their own AI coding agent on their own stages, from their own machine and Git identity. Another teammate reviewed each pull request, and CI had to pass before a merge.

| Member | Primary ownership |
|---|---|
| Cristian Gramada (`cristiangramada`) | Repository owner and hosted accounts; Stages 1–9 (initial release, Assignment 2); Stage 14a staging deployment; finished Stage 13 with Garrison's agreement; Stage 14b production; final package |
| Jennifer Garcia (`jen-exe`) | Stage 10 (remove atmosphere), Stage 11 (game-room messaging, FR-10) |
| Garrison Gibson (`Gibson74`) | Stage 12 (reporting and moderation, FR-12), Stage 13 (final acceptance, started) |

The in-class exercises (business plan, backlogs, requirements, UML, architecture, GUI, implementation prompts, test cases) were team work.

**Stakeholders:** the course instructor (grading and requirements), Cal Poly Pomona students (users), student administrators (moderation), and the team.

## 7. Plan and milestones

**Original plan** (Business Plan; Project and Sprint Backlogs): three four-week sprints.

| Sprint | Focus | Planned outcome |
|---|---|---|
| 1 (weeks 1–4) | Requirements, diagrams, data model, walking skeleton | A game request goes from the interface through the service layer to the database |
| 2 (weeks 5–8) | Accounts, profiles, game creation, browsing, participation | Create, find, join and leave games |
| 3 (weeks 9–12) | Messages, My Games, testing, accessibility, deployment | A stable deployed app that passes the primary workflow |

**What happened** (`docs/roadmap.md` and the stage handoffs):

| Date (2026) | Milestone |
|---|---|
| Oct 5 | Software architecture specification (Exercise 5) |
| Nov 2 | Test case specification (Exercise 8) |
| Nov 5–8 | Stages 1–9: foundation, database and security, accounts, profiles, games, discovery, join/leave, My Games, quality pass. Assignment 2 initial release (local) |
| Nov 24 | Stage 10: atmosphere removed (PR #17) |
| Nov 28 | Stage 11: game-room messaging (PR #19); Stage 14a: staging at `bronco-pickup-staging.vercel.app` (PR #20); Stage 12: reporting and moderation (PR #21) |
| Dec 5 | Stage 13 local acceptance and first load tests (PR #23) |
| Dec 10 | Stage 13 finished (PR #24); Stage 14b: production at `https://broncopickup.me` (PR #25); polish skipped and final CI run on `main` (PR #26); final package |

The stages followed phased implementation prompts (Exercise 7, `implementation-prompts/`), one stage per approval.

## 8. Budget and resources

| Resource | Plan | Cost |
|---|---|---|
| Hosting | Vercel Hobby | $0 |
| Database, authentication, file storage | Supabase Free | $0 (spend cap on) |
| Email | Resend Free (SMTP for Supabase Auth) | $0 |
| Domain `broncopickup.me` | GitHub Student Developer Pack (Namecheap), first year; auto-renew off | $0 (as stated by Cristian) |
| Source control and CI | GitHub (private repository, Actions) | $0 (as stated by Cristian) |
| Tools | Node.js, Next.js, TypeScript, Tailwind, Vitest, Playwright, VS Code | free and open source |

Billing was reviewed on 2026-12-10 (`docs/acceptance-report.md` → NFR-11).

## 9. Assumptions and constraints

- An address ending exactly in `@cpp.edu` with a confirmed inbox counts as a student. This is a format and inbox check, not university identity verification.
- Campus times are America/Los_Angeles on every device.
- Free-plan limits apply: Supabase pauses a project after 7 days without activity and has no backups on Free; Resend allows 100 emails a day.
- No paid AI service may be needed at runtime (NFR-11). The app has no AI feature.
- Locations are demo meeting points; the app never reserves a facility.

## 10. Risks

| Risk | Impact | Response |
|---|---|---|
| Empty platform (network effect) | Little value for the first users | Seeded demo games locally; a small controlled pilot (Business Plan 3.2) |
| Several students joining the last spot at once | Over-capacity games | Capacity enforced by one database function under a row lock; tested with 20 simultaneous joins |
| Free plan pauses or limits | Site down before a demo or grading | Runbook: open the site every few days; check health before a demo |
| Email filed as spam at cpp.edu | Students miss confirmation emails | Open: SPF, DKIM and DMARC pass; testers check Junk (Stage 14a) |
| Team availability | Late stages unowned | Stage 13 finished and Stages 14b and the package done by Cristian, with the scope decisions recorded (A15–A18) |
| No backups on the Free plan | Data loss can't be undone | Forward-only migrations; production holds only test and demo data |

## 11. Approval and change control

- Requirements authority: `functional-requirements.md`. A change to a requirement or default needs a dated decision-log entry agreed by the team.
- Each stage's owner approved their stage; another teammate reviewed the pull request; CI (`app` and `integration` jobs) had to pass before merge.
- Decisions A15–A18 (2026-12-10) were made by the project owner, Cristian, who finished the project alone; Jennifer and Garrison didn't confirm them. Each entry in the decision log records who decided it and why.
