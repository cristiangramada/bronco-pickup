# Bronco Pickup Implementation Decisions

All decisions below are proposed implementation defaults for development, dated November 5, 2026. They fill gaps in the supplied materials and may be revised through an explicit contract update. Existing FR/NFR wording remains unchanged.

## D01 Identity and eligibility

Trim and lowercase email; require a syntactically valid address whose domain is exactly cpp.edu. Reject subdomains and suffix matches such as cpp.edu.evil.com. Enforce at the trusted Supabase signup boundary as well as the form, including direct Auth API attempts. No official SSO. Hosted accounts require email confirmation before protected use; isolated tests use controlled local mail confirmation. Suggested password length is 12–128 characters, subject to verified provider policy. Include reset-password recovery in authentication implementation.

## D02 Public and private information

Visitors can browse upcoming active games and read details and limited rosters: opaque profile ID, display name and approved avatar reference only. Email, role, bio, preferences, schedule, reports and message bodies are private. A student reads/edits their own full profile; no standalone public profile directory. The avatar is optional and visible as part of the limited roster.

## D03 Organizer and capacity

Creation atomically inserts the game and one organizer membership. Organizer counts once and cannot leave their own active game. Student join retries return existing membership without duplicating it. Capacity is an integer from 2 to 30, a product default derived from the UI rather than a formal requirement. Creation, join, leave, capacity edits and moderation removal serialize on the same game row. Reject capacity reductions below committed attendance. Ordinary direct membership mutations are forbidden outside the transaction functions.

## D04 Campus time

Store starts_at as a UTC timestamptz; accept and display campus time using America/Los_Angeles, independent of the browser timezone. Reject nonexistent daylight-saving local times; ambiguous local times require the user to select one of the two explicit offsets. Validate the selected offset against that timezone. Reject creation/edits at or before trusted database time. Discovery date boundaries are campus midnight to next campus midnight converted separately to UTC, never an assumed 24-hour duration.

## D05 Lifecycle

Store active or removed. Derive past when starts_at <= database now(), otherwise full when attendance equals capacity, otherwise open. Removal takes precedence. No cancellation feature is included. After start, normal active game details remain reachable by direct link; discovery/My Games exclude past games. Current participants may read past message history, but posting, editing, joining and leaving stop at start. Removed games deny all ordinary detail, membership and message access, including to the organizer; administrators retain review access.

## D06 Forms and vocabulary

Trim text and reject blank required fields. Display name 1–80 characters; bio 0–500; game title 1–120; description 1–2000; message 1–2000; report reason 1–1000. Render all user text as plain text. Sports: Tennis, Basketball, Soccer, Volleyball, Badminton. Skill: Beginner, Intermediate, All levels. Atmosphere: Casual, Competitive. Locations: BRIC Courts, Kellogg Courts, University Quad, Bronco Recreation Field, Activity Center. These supplied demo labels need campus validation and do not imply facility access or reservations. Profile skill_levels maps selected sports to one allowed skill value each. Optional avatars: JPEG/PNG/WebP, at most 2 MiB; validate actual image content, store under the owner's path, reject SVG, and strip metadata/re-encode before publication. Storage checks repeat authorization.

## D07 Session and bootstrap recovery

Validate sessions on trusted server/data boundaries; refresh using the supported Supabase server integration selected in phase 03. Expired/invalid sessions deny writes and clear account-specific UI caches. Return to a safe local path after sign-in; reject external redirect URLs. Profile bootstrap is idempotent and uniquely keyed to auth user; retry on the server when missing. If bootstrap still fails, show retry/sign-out and block dependent writes, never simulate successful onboarding. Sign-out clears private client data and closes subscriptions. Password reset does not bypass email eligibility or confirmation.

## D08 Messages and revocation

Only current participants read nonremoved game messages; only current participants of future active games post. Membership is checked at each request. Leaving immediately removes future reads/writes and delivery rights; already downloaded text cannot be recalled. Initially prefer short polling with authenticated membership checks over Realtime to simplify revocation. If Realtime is added, require demonstrated revocation before enabling it. Administrator access is for report review, with no administrator posting privilege unless they independently participate.

## D09 Reporting and moderation

An authenticated student can report an active game they can view or a nonremoved message they currently have permission to read, including a past game's visible message. Set reporter from the session. Use a unique reporter/target pair so retries acknowledge the existing report without duplicates. Reporters cannot read the queue or modify reports. Trusted administrators may dismiss or remove a reported target atomically with resolution. Game removal hides it from discovery and schedules and denies ordinary access to its room; message removal hides its body from ordinary history. Retain records for authorized review. Provision administrator status out of band through a controlled database operation; never trust signup metadata or student-editable profile fields. Administrators do not gain general profile/game edit privileges.

## D10 Release scope

The initial assignment package may omit messaging and moderation if explicitly disclosed. The final project must include both. No broadening to cancellations, groups, followers, reservations, calendar integration, notifications, private messaging, rankings, leagues, native apps or multiple universities. Do not invent a submission deadline; none was supplied.

---

# Amendments — team review, 2026-11-05

Decided by the project owner (Cristian) in a structured review before Stage 2. Each amendment **supersedes** the matching part of D01–D10 above. These remain team product decisions, not instructor requirements.

## A01 Email eligibility and confirmation (confirms D01)

Registration accepts only addresses whose domain is exactly `cpp.edu` (no subdomains or look-alikes). Email confirmation is required before any protected action. Local development uses the Supabase local test inbox. A hosted deployment needs a free outside email (SMTP) service, which is a deployment prerequisite.

## A02 Password length (amends D01)

Passwords must be **8–128 characters** (was 12–128). Owner's choice for easier sign-up. Note: NIST guidance asks for 15+ when a password is the only factor; revisit before any real public launch.

## A03 Roster and organizer privacy (amends D02)

Visitors (signed out, or signed in but unconfirmed) may browse games and see details, counts and open spots, but **not names or avatars**. They see a prompt to sign in to see who's playing. Only signed-in, confirmed students see the organizer's display name/avatar and the participant list. Applies to every data path: pages, API responses, RPCs and RLS, not just the UI. The "limited roster" for visitors in data-and-api-contracts.md and implementation-baseline.md therefore becomes "counts only".

## A04 Organizer and capacity (confirms D03)

The organizer counts as one player and cannot leave their own game. Capacity stays an integer from 2 to 30.

## A05 Cancellation (confirms D10 exclusion)

No game cancellation in Assignment 2. **Known gap:** an organizer whose plans change cannot call a game off; they can only edit its details. This must be disclosed in the implemented-versus-pending checklist and is a candidate for the final project.

## A06 Editing after others join (extends D03/D05)

Organizers may edit all fields until the game starts. Capacity cannot drop below current attendance. Game details show a visible "Updated <campus time>" note whenever the game was edited after creation (games.updated_at > created_at). There are no notifications (out of scope).

## A07 Locations and sports (replaces D06 sports and locations)

Fixed reference data. Each game's sport must be offered at its location, enforced in the database (a location–sport mapping table checked by game create/update), the domain layer and the form.

| Location | Sports offered |
|---|---|
| BRIC | Basketball, Volleyball, Indoor Soccer, Badminton, Pickleball, Racquetball, Squash, Rock Climbing, Swimming |
| Tennis Courts | Tennis, Pickleball |
| Auxiliary Athletics Field | Soccer, Flag Football, Frisbee |
| Bronco Commons | Badminton, Soccer, Flag Football, Frisbee |

The full sport list is the union of the above: Basketball, Volleyball, Indoor Soccer, Soccer, Badminton, Pickleball, Racquetball, Squash, Rock Climbing, Swimming, Tennis, Flag Football and Frisbee. Labels are the owner's, title-cased. These names imply no facility access or reservation. Store sports and locations as reference tables (not hard-coded enums) so the team can correct names later with a small migration.

## A08 Skill levels (replaces D06 skill vocabulary)

- Game skill level: Beginner, Intermediate, Advanced, All levels.
- Profile skill per preferred sport: Beginner, Intermediate, Advanced.

Atmosphere (Casual, Competitive) and all other D06 limits are unchanged.

## Follow-up for implementation

`app/src/domain/vocabulary.ts` and the preview sample data still reflect the original D06 lists. Stage 2 updates them together with the database reference data.

---

# Amendment — owner confirmation after Stage 2, 2026-11-05

## A09 Password maximum (amends A02)

Passwords must be **8–72 characters** (was 8–128). Supabase Auth rejects passwords longer than 72 characters (bcrypt limit); Stage 2 verified this against the local Auth server (72 accepted, 73 rejected). D01 already made length subject to verified provider policy. The project owner (Cristian) confirmed 8–72 on 2026-11-05. The A02 minimum and its NIST note are unchanged.

## A10 Hosted email delivery (extends A01)

Decided by the project owner (Cristian), 2026-11-05.

- **Provider:** Resend's free tier, connected to hosted Supabase Auth as custom SMTP. Supabase's built-in email sends only 2 emails per hour, and only to project team members, so it can't serve real students.
- **Sender domain:** a domain claimed free for the first year through the GitHub Student Developer Pack (for example a `.me` or `.tech` name). It is verified in Resend with the DNS records Resend gives (SPF/DKIM), and email is sent from a `no-reply@` address on that domain. The same domain may later serve the Vercel deployment.
- **Email confirmation stays on (A01).** Password reset (D01) also depends on this delivery path.
- **Fallback:** if the student-pack domain or Resend isn't available at deployment, use Gmail SMTP with an app password on a new team-owned Gmail account (never a personal one). Turning off confirmation is a last resort, because it allows registering with someone else's `@cpp.edu` address.
- **Cost (NFR-11):** $0 for the Assignment 2 and final-project period. The domain renews at the registrar's normal price after the first year, so decide before renewal whether to keep it. Re-check Resend's free limits on its official pricing page at setup.
- **Verification before any demo:** send confirmation and reset emails to at least two real `@cpp.edu` inboxes and check they arrive and don't land in spam.
- **Scope:** this affects only hosted deployment. Local development and tests keep using the Mailpit test inbox, and no application code depends on the provider. No secrets in the repo: the Resend API key (used as the SMTP password) lives only in the Supabase dashboard.

## A11 Avatar re-encoding and direct Storage uploads (extends D06)

Decided by the project owner (Cristian), 2026-11-05.

- **Decision:** keep the Stage 4 design. Photos uploaded through the app are always checked and re-encoded on the server (512×512 WebP, no metadata). Students keep upload rights on their own folder in the `avatars` bucket, and the server never uses the secret key for photo uploads.
- **Accepted gap:** a student who calls the Storage API directly with their own session can store a WebP that skipped re-encoding (for example one that still carries metadata) and use it as their own photo.
- **Why it's acceptable:** Storage still accepts only WebP, at most 2 MiB, in the student's own folder, named `<own id>/<uuid>.webp`, at most 3 objects. It is served only as `image/webp` with `nosniff` and a sandbox CSP, it is visible only to signed-in students (A03), and it affects only that student's own photo and data.
- **Rejected alternative:** publishing processed photos with the secret key and removing students' insert rights. It would close the gap but uses the service role for a step of an ordinary student request, which the plan avoids.
- **Revisit** before any real public launch, together with moderation of photo content.

---

# Amendment — owner decision during Stage 6, 2026-11-06

## A12 Skill-level filter matching (extends A08)

Decided by the project owner (Cristian), 2026-11-06. No source defined how the discovery skill filter treats games marked All levels (phase 07 asks for one shared rule).

- **Any level** (no filter): every game.
- **Beginner**, **Intermediate** or **Advanced**: games at that level **and** games marked All levels, because an All-levels game welcomes players of every level.
- **All levels**: only games marked All levels.
- **Why:** the filter answers "which games can a player at this level join?". Beginners always see the games that welcome them, organizers who choose All levels aren't left out of filtered searches, and every filter choice gives a different result.
- **Rejected alternatives:** exact matching for every level (beginners would miss All-levels games); making "All levels" show every game (it would duplicate "Any level").
- **Where it lives:** one definition in the database (`app_private.skill_filter_matches`, used by `list_games`) and one in the domain (`skillFilterMatches` in `app/src/domain/discovery-rules.ts`); tests check they agree. The Skill level filter explains it: "A level also shows games open to all levels."

# Amendment — team decision for the final project, 2026-11-08 (applied in Stage 10, 2026-11-24)

## A13 Remove atmosphere (amends D06 and A08; changes FR-04 and FR-05)

Agreed by the team on 2026-11-08, applied in Stage 10 (PR #17).

- Games no longer have an atmosphere (Casual/Competitive). It is gone from the database (`games.atmosphere` and its check), the create/edit form and input, game details, game cards, My Games, the discovery filters and URL, the demo seed, the tests and the active contracts.
- Discovery keeps five filters: sport, campus date, location, skill level and open spots.
- `functional-requirements.md` is read-only and still names atmosphere under FR-04 and FR-05; this entry is the record that the final project drops it.

# Amendment — final acceptance scope, 2026-11-24

## A14 Usability study with the three team members; load test kept (amends the NFR-04 verification criterion)

_Its NFR-04 part is superseded by A16 (2026-12-10); its NFR-02 part still applies._

Agreed by the whole team (Cristian, Jennifer, Garrison), 2026-11-24. Applies to Stage 13.

- **NFR-04 usability:** the moderated study runs with **the three team members** instead of at least five representative students. No one outside the team takes part, and no feedback is invented or produced by AI users.
  - The pass rules are unchanged: at least 80% of participants create or find a game, join it, send a message and find it under My Games without help within 10 minutes, and the average ease-of-use rating is at least 4 out of 5. With three participants, 80% means all three must finish.
  - Each session is moderated by another team member, follows the written script and is recorded on the recording sheet.
  - **Limitation, reported with the result:** the participants built the app, so they know the workflow already. The result shows the workflow can be completed; it is weaker evidence of usability for new students than the original five-student study would be.
- **NFR-02 performance:** unchanged. The load test uses 25 **simulated** signed-in users driven by a script against the hosted app (no real participants needed): at least 95% of game-list, details, My Games, join/leave and message requests within 2 seconds, and initial page loads within 3 seconds on a documented simulated broadband connection.
- `functional-requirements.md` and `software-requirements-specification.md` keep the original five-student wording as historical records; this entry is the record of the final project's scope.

# Amendment — browser compatibility scope, 2026-12-10

## A15 NFR-09 on Chrome, Edge and Safari; Firefox not tested (amends the NFR-09 verification criterion)

Decided by the project owner (Cristian) on 2026-12-10 for Stage 13. Jennifer and Garrison weren't available to confirm it: Cristian is finishing the final project alone.

- **NFR-09 is judged on Chrome, Edge and Safari:**
  - **Chrome and Edge:** the real installed browsers, the latest stable on the test date. The complete workflow is automated against the local production build, which is the same code as staging.
  - **Safari:** a manual run of the complete workflow on staging, on macOS and on an iPhone.
  - Results are recorded with versions and platforms. No further Chrome or Edge runs against staging are required.
- **Firefox is not tested for the final project.** The acceptance report says so, and no Firefox result is claimed.
- The original wording in `functional-requirements.md` and `software-requirements-specification.md` stays as the historical record; this entry is the record of the final project's scope.

# Amendment — usability scope, 2026-12-10

## A16 No usability study in the final project (supersedes the NFR-04 part of A14)

Decided by the project owner (Cristian) on 2026-12-10. Cristian is finishing the final project alone, so the three-member study planned in A14 is withdrawn.

- **The final project includes no NFR-04 usability study,** neither with team members nor with outside students.
- NFR-04 isn't claimed as met. The acceptance report lists it as out of scope for the final project.
- The primary workflow's completion is covered by automated runs (NFR-08: 20 consecutive three-account runs) and the manual Safari runs on macOS and iPhone (NFR-09). They show the workflow works; they aren't usability evidence.
- The original wording in `functional-requirements.md` and `software-requirements-specification.md` stays as the historical record; this entry is the record of the final project's scope.

# Amendment — page-load criterion, 2026-12-10

## A17 Initial page loads judged at 95% within 3 seconds (amends the NFR-02 verification criterion)

Decided by the project owner (Cristian) on 2026-12-10, **after** three staging load-test runs (Stage 13). In each run, 1 of 30 page loads took over 3 s: the first one, at the instant all users started.

- **NFR-02's page-load part passes** when at least **95%** of the initial page loads measured in a run finish within 3 seconds on the documented simulated broadband connection. This matches the request part, which was already judged at 95% within 2 seconds.
- Every load over 3 s is still reported with its time and context; none is dropped from the results.
- The request part is unchanged: at least 95% of game-list, details, My Games, join/leave and message requests within 2 seconds, each group on its own.
- The original wording in `functional-requirements.md` and `software-requirements-specification.md` stays as the historical record; this entry is the record of the final project's scope.


# Amendment — production environment, 2026-12-10

## A18 Production reuses the staging environment (amends phase prompt 13, step 2)

Decided by the project owner (Cristian) on 2026-12-10 for Stage 14b. Jennifer and Garrison weren't available to confirm it: Cristian is finishing the final project alone.

- **One hosted environment.** Production is the Stage 14a environment: the Supabase project `bronco-pickup-staging` and the Vercel project `bronco-pickup-staging` (Function Region `pdx1`). It now answers at `https://broncopickup.me` (`www` redirects there); `https://bronco-pickup-staging.vercel.app` keeps working and reaches the same database.
- **Effect:** one environment to set up, keep awake and review for cost; the Free plan's second active Supabase project stays unused. The Stage 13 load-test and Safari results were measured on this same environment.
- **What changes:** phase prompt 13 asks for separate production data. There is none: data created while testing (the Stage 12 and Safari test games, earlier test accounts) stays visible on the production site. Load tests (`app/scripts/load-test/`) still run against this database, so run `cleanup.sql` after each one and don't run one during a demo.
- **Still true:** pull requests build no previews ("Only build production"), so nothing untrusted points at this data; no secret key is on Vercel; `db reset` and `config push` are never run against it.
- The runbook names the environment "production" from Stage 14b on; the project names keep the word "staging" (renaming changes nothing that matters and risks breaking links).
