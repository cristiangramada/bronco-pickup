# Bronco Pickup Use Case Specification

Version 1.0 implementation baseline, November 5, 2026. These scenarios expand the existing UML and preserve the UC identifiers in the original test specification. Each success outcome requires real persisted state. D01–D10 in decision-log.md define proposed product defaults.

> **As built (final project, 2026-12-10).** All twelve use cases are implemented and tested (`test-plan-and-results.md`). UC-04 and UC-05 no longer include atmosphere (decision-log A13). Game-room messages (UC-10) arrive by polling every 4 seconds. Organizer cancellation stays out of the release (A05). The use-case and activity diagrams are in the team's UML document from Exercise 4 (`Original-Ex4-UML-Use-Case-and-Activity-Diagrams.pdf` in the submission package; `bronco-pickup-high-level-uml-diagrams.pdf` in the repository and in the source ZIP's `project-materials/`); its "Create a Game" activity still shows the atmosphere field.

## Actors and common behavior

Visitor, authenticated student, organizer as a student role, and trusted administrator match the supplied UML. Supabase is the external identity/data system. All protected operations validate sessions at trusted boundaries. Failed operations preserve previously committed data and show actionable feedback. Common validation, privacy, time, retry and lifecycle rules are in data-and-api-contracts.md.

## UC-01 Register sign in and sign out

Actor: Visitor or student. Requirement: FR-01. Verification: TC-01, TC-02.

Preconditions: Visitor has access to registration/sign-in; signup email is unused.

Main flow: Open registration; submit eligible email and password; confirm the email; sign in; restore session on reload; sign out.

Success outcome: One confirmed account and recoverable profile exist; sign-out removes the active session and private UI data.

Alternatives and failures: Invalid email/password is rejected at trusted boundaries. Unconfirmed email shows confirmation instructions. Duplicate account and bad credentials use provider-safe feedback. Expired sessions require sign-in; bootstrap failure offers retry/sign-out without fabricated success.

## UC-02 Manage student profile

Actor: Authenticated student. Requirement: FR-02. Verification: TC-03.

Preconditions: A valid session and own profile exist or can be bootstrapped.

Main flow: Open Profile; edit name, bio, preferred sports and per-sport skills; optionally upload avatar; save and reload.

Success outcome: Only the actor’s permitted profile fields persist; an absent avatar has a usable fallback.

Alternatives and failures: Invalid fields/image preserve form data. Other-user or role edits are denied. Upload failure does not erase the previous avatar.

## UC-03 Browse and search games

Actor: Visitor or student. Requirement: FR-03. Verification: TC-04, TC-16.

Preconditions: Upcoming active fixtures may exist.

Main flow: Open discovery; enter title, sport or location query; load matching future games; paginate and open a result.

Success outcome: Results reflect committed future active games with current attendance and stable ordering.

Alternatives and failures: No matches produces a useful empty state. Network failure offers retry without claiming there are no games.

## UC-04 Filter games

Actor: Visitor or student. Requirement: FR-04. Verification: TC-04, TC-16.

Preconditions: Discovery is available.

Main flow: Set sport, campus date, location, skill, atmosphere and availability; combine filters; clear them.

Success outcome: All selected constraints apply together; reset restores the default upcoming list.

Alternatives and failures: Invalid filter values are rejected. Empty results retain filters and offer reset. Campus day boundaries follow D04.

## UC-05 Create game

Actor: Authenticated student. Requirement: FR-05. Verification: TC-06, TC-07, TC-16.

Preconditions: Confirmed account/profile and a future campus time.

Main flow: Open Create Game; enter all fields including description; submit once; view committed details, discovery and My Games.

Success outcome: One game and one organizer membership commit atomically; organizer counts once and appears in the schedule.

Alternatives and failures: Missing fields/past or invalid DST times fail with field feedback. Transaction failure saves neither record. Uncertain retry uses request_id rather than duplicating a game.

## UC-06 Edit own game

Actor: Game organizer. Requirement: FR-06. Verification: TC-08.

Preconditions: Actor owns an active future game.

Main flow: Open edit; change allowed fields; submit with version; view updated details and discovery.

Success outcome: Authorized changes persist without changing owner or losing memberships.

Alternatives and failures: Nonowner rejected. Stale version or concurrent capacity change requires refresh. Capacity below committed attendance, invalid input and started/removed games reject the edit.

## UC-07 View game details

Actor: Visitor or student. Requirement: FR-07. Verification: TC-05, TC-06, TC-09, TC-10, TC-11, TC-16.

Preconditions: Requested game exists and is active.

Main flow: Open direct link or discovery card; inspect full fields, organizer, safe roster, count, remaining places and derived status.

Success outcome: Details disclose only permitted fields and committed availability.

Alternatives and failures: Removed/missing returns unavailable. Past details remain readable but joining is disabled. Message bodies are not included in public detail data.

## UC-08 Join and leave game

Actor: Authenticated student. Requirement: FR-08. Verification: TC-09, TC-10, TC-11, TC-16.

Preconditions: Game active/future; actor eligible; join requires free capacity.

Main flow: Open details; join; refresh roster and My Games; leave before start; refresh both views.

Success outcome: One membership per actor; successful leave removes it and frees one place.

Alternatives and failures: Signed-out actor signs in. Full/started/removed rejects join. Duplicate join and absent leave are idempotent. Organizer cannot leave. Leaving revokes subsequent room access.

## UC-09 Check capacity

Actor: Included behavior of creation editing and participation. Requirement: FR-09. Verification: TC-08, TC-09, TC-10, TC-11, TC-16.

Preconditions: Operation targets a game or new capacity.

Main flow: Lock game; count committed memberships; validate capacity and time; commit an allowed change; return count and availability.

Success outcome: Attendance never exceeds capacity; 20 distinct final-slot contenders produce exactly one new membership.

Alternatives and failures: Full game/reduction below attendance rejects without partial writes. Duplicate requests do not consume another place. A stale card is corrected from server state.

## UC-10 Use game room messages

Actor: Current participant. Requirement: FR-10. Verification: TC-12, TC-13, TC-16.

Preconditions: Current membership in active game; posting requires future start.

Main flow: Open room; read permitted history; submit plain-text message; other participant refreshes/polls; reload.

Success outcome: Message persists once with authenticated author and stable order; both participants can retrieve it.

Alternatives and failures: Blank/oversized messages rejected. Nonmember/signed-out/left user denied reads/writes and further delivery. Past history is readable to current members but posting is closed. Removed game denies ordinary room access.

## UC-11 View My Games

Actor: Authenticated student. Requirement: FR-11. Verification: TC-06, TC-09, TC-11, TC-14, TC-16.

Preconditions: Valid session.

Main flow: Open My Games; inspect hosted/joined upcoming games; open details; refresh after participation changes.

Success outcome: Only actor-related future active games appear once, derived from committed records.

Alternatives and failures: No games shows useful actions. Signed-out access denied; account switch clears prior schedule. Past/removed/unrelated games excluded.

## UC-12 Report and moderate content

Actor: Authenticated reporter and trusted administrator. Requirement: FR-12. Verification: TC-15.

Preconditions: Reporter can currently view target; administrator provisioned independently.

Main flow: Submit visible game/message with reason; receive acknowledgment; administrator reviews queue and dismisses or confirms target removal; refresh student views.

Success outcome: Report and resolution persist; removed targets vanish from ordinary access while administrator evidence remains.

Alternatives and failures: Invisible targets rejected. Repeat report acknowledges existing item. Students cannot view/modify queue, resolve reports or self-promote. Concurrent resolutions are idempotent or return conflict without partial removal.

## Primary acceptance scenario

A creates a future tennis game of capacity four. B and C discover it, inspect details and join. Attendance is three including A; one place remains. Participants exchange a persisted message. Reloaded My Games shows the game once for all three. Execute 20 consecutive isolated runs for final reliability acceptance; individual successful demonstrations do not establish that threshold.
