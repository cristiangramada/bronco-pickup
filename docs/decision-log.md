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
