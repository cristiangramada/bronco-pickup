# Bronco Pickup Software Requirements Specification

Version 1.0 implementation baseline, November 5, 2026. Prepared for CS 4800.02 Fall 2026. This specification consolidates the existing project requirements into a development reference for a responsive, customer-facing CPP pickup sports application.

> **As built (final project, 2026-12-10).** The wording below is kept as the historical baseline. Changes decided later, each in `decision-log.md`: atmosphere was removed from FR-04 and FR-05 (A13); NFR-04 is out of scope (A16); NFR-09 is judged on Chrome, Edge and Safari (A15); NFR-02 page loads are judged at 95% within 3 seconds (A17). Hosting is Vercel and Supabase as planned; the app runs at `https://broncopickup.me`. Results: `test-plan-and-results.md`.

## Purpose and users

Students create, discover and join informal campus games, coordinate in a participant room and track upcoming activities. Visitors browse; authenticated students manage their own activity; organizers edit owned games; trusted administrators review reported content. Supabase provides authentication and persistent data; Vercel is the planned hosting platform.

## Requirements authority

The following requirements and verification criteria are reproduced from ../functional-requirements.md without changing their meaning. Implementation decisions are maintained separately in decision-log.md. Supporting sources and conflicts are documented in implementation-baseline.md. Use-case behavior is specified in use-case-specification.md; interfaces are in data-and-api-contracts.md.


## 1. Functional Requirements

**FR-01 — Student registration and authentication**  
The system shall allow students to register, sign in, and sign out. The prototype shall validate that the registration email follows an approved CPP email format; official university single sign-on is not required.

**FR-02 — Student profiles**  
The system shall allow students to create, view, and edit profiles containing a name, optional avatar, preferred sports, skill levels, and a short biography.

**FR-03 — Game discovery**  
The system shall allow students to browse and search upcoming pickup games.

**FR-04 — Game filtering**  
The system shall allow students to filter games by sport, date, CPP campus location, skill level, atmosphere, and available player capacity.

**FR-05 — Game creation**  
The system shall allow an authenticated student to create a game by providing a title, sport, description, date, time, campus location, skill level, atmosphere, and maximum number of players.

**FR-06 — Game editing**  
The system shall allow a game organizer to edit the details of a game they created.

**FR-07 — Game details**  
The system shall display each game’s details, organizer, participant list, remaining availability, capacity, and current status.

**FR-08 — Join and leave participation**  
The system shall allow authenticated students to join a game when space is available and leave a game before the event.

**FR-09 — Capacity management**  
The system shall prevent the number of participants in a game from exceeding the organizer-defined maximum capacity.

**FR-10 — Game-room messaging**  
The system shall provide a discussion area associated with each game in which its participants can exchange messages.

**FR-11 — My Games**  
The system shall provide a My Games page showing upcoming games that the signed-in student created or joined.

**FR-12 — Content reporting and moderation**  
The system shall allow users to report inappropriate games or messages and allow a prototype administrator to review and remove reported content.

## 2. Non-Functional Requirements and Verification Criteria

**NFR-01 — Responsive design**  
The application shall support both desktop and mobile web browsers.

*Verification criterion:* Execute the complete create, browse, join, message, and My Games workflow at viewport widths of 375, 768, 1024, and 1440 pixels. Every step must remain usable with no clipped controls, overlapping content, or unintended horizontal scrolling.

**NFR-02 — Performance**  
The application shall respond quickly enough to support normal classroom and pilot use.

*Verification criterion:* Under a test load of 25 simultaneous users, at least 95% of game-list, game-details, My Games, join/leave, and message requests must complete within 2 seconds. Initial page loads must complete within 3 seconds on a simulated broadband connection.

**NFR-03 — Availability and deployment readiness**  
The deployed application shall remain operational throughout demonstrations and usability tests.

*Verification criterion:* During each scheduled 30-minute demonstration or testing session, an automated check performed once per minute must receive a successful response for 100% of checks. The complete primary workflow must also pass immediately before each demonstration.

**NFR-04 — Usability**  
CPP students shall be able to understand and complete the primary workflow with minimal assistance.

*Verification criterion:* In a moderated test with at least five representative students, at least 80% must create or find a game, join it, send a message, and locate it under My Games without moderator assistance and within 10 minutes. The average post-test ease-of-use rating must be at least 4 out of 5.

**NFR-05 — Accessibility**  
The application’s primary workflow shall be accessible to keyboard and assistive-technology users.

*Verification criterion:* All primary workflow screens must have zero critical or serious automated accessibility violations, and every interactive control must be reachable and operable using only a keyboard. Form fields must have programmatically associated labels, images must have appropriate alternative text, and text must meet WCAG 2.1 AA contrast requirements.

**NFR-06 — Security and authorization**  
The application shall protect authenticated functions and prevent users from modifying resources they do not own or administer.

*Verification criterion:* Security tests must demonstrate that unauthenticated users cannot create, edit, join, leave, message, report, or access My Games; ordinary users cannot edit another user’s profile or game; and only administrators can remove reported content. All defined authorization tests must pass.

**NFR-07 — Data integrity and concurrency**  
Participant, capacity, message, and My Games data shall remain consistent across the application.

*Verification criterion:* When at least 20 simultaneous join requests are submitted for the final available position in a game, exactly one request must succeed and the recorded participant count must never exceed capacity. After every successful join or leave operation, the participant list, availability, and My Games results must agree in 100% of integration tests.

**NFR-08 — Reliability of the primary workflow**  
The end-to-end create-discover-join-coordinate workflow shall operate without failures.

*Verification criterion:* Run the primary workflow at least 20 consecutive times using three test accounts. All 20 runs must complete without an unhandled error, and every resulting game, participant, and message record must appear correctly for the relevant users.

**NFR-09 — Browser compatibility**  
The application shall operate on commonly used modern browsers without browser-specific failures.

*Verification criterion:* The complete primary workflow must pass on the latest stable versions of Chrome, Edge, Firefox, and Safari available at the time of final testing, with no critical visual or functional defects.

**NFR-10 — Maintainability and testability**  
The codebase shall support collaborative development, automated testing, and efficient defect correction.

*Verification criterion:* The production build, TypeScript type check, and linting process must complete with zero errors. All automated unit and integration tests must pass, and the critical modules for authentication, game creation, filtering, participation, messaging, and My Games must achieve at least 80% statement coverage.

**NFR-11 — Cost constraint**  
The class-project version shall operate using free, open-source, or student-accessible services.

*Verification criterion:* At the end of every sprint, billing dashboards for all hosted services must show $0 in charges, no paid AI service may be required at runtime, and measured usage must remain within the applicable Supabase and Vercel free-plan limits.

## Scope Boundary

The initial release does not include permanent sports groups, friends or followers, public activity feeds, facility reservations, calendar integration, automated push notifications, private direct messages, rankings, tournaments, leagues, native mobile applications, or multi-university support.

## Release acceptance

The initial Assignment 2 release is a functional subset with source ZIP, screenshots, setup instructions and supporting specifications. Its intended scope is FR-01–FR-09 and FR-11, subject to actual verification, with FR-10/FR-12 explicitly pending when omitted. It is not evidence that all final project requirements passed. The final release covers every FR/NFR and the primary create/discover/join/message/My Games workflow. Source inclusion and screenshots are required by the supplied assignment; a hosted link is optional.

## Constraints and dependencies

Use one Next.js/TypeScript/Tailwind application with Supabase PostgreSQL/Auth and database authorization. Target $0 classroom operation; verify current provider terms before provisioning. Student eligibility uses email format and confirmation, not official SSO. Demo location labels provide meeting points without reserving facilities. Hosted credentials, real student participation and executed browser/load/uptime checks are needed for final acceptance.
