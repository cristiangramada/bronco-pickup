# Bronco Pickup — implemented versus pending (Assignment 2 initial release)

As of 2026-11-28 (Stage 11 merged; Stage 14a staging deployed). Requirement wording: [`../functional-requirements.md`](../functional-requirements.md). Evidence and measured results: [`acceptance-report.md`](acceptance-report.md). Everything below was run on a local Supabase stack (Docker) with a production build of the app, unless it says staging. A **staging** copy runs at `https://bronco-pickup-staging.vercel.app` (Stage 14a: one hosted two-account workflow passed; see [`phase-handoffs/stage-14a.md`](phase-handoffs/stage-14a.md)); production isn't deployed and nothing has been submitted to Canvas.

Key: ✅ implemented and verified locally · 🟡 partly verified (what's missing is named) · ⏳ pending (final project)

## Features (FR)

| | Requirement | Status | What works now / what's missing |
|---|---|---|---|
| ✅ | FR-01 Registration and authentication | Implemented | Register with an address ending exactly in `@cpp.edu`, confirm by email (local test inbox), sign in, sign out, forgot/reset password. Sessions are checked on the server on every request. Not official university sign-on (not required). |
| ✅ | FR-02 Student profiles | Implemented | Display name, short bio, preferred sports with a skill level each, optional photo (re-encoded on the server, visible to signed-in students only). |
| ✅ | FR-03 Game discovery | Implemented | Public list of upcoming games with search (title, sport, location) and paging. |
| ✅ | FR-04 Game filtering | Implemented | Sport, campus date, location, skill level and open spots; kept in the URL. Atmosphere was removed in Stage 10 (decision-log A13). |
| ✅ | FR-05 Game creation | Implemented | Title, sport, description, date, time (campus time), location, skill level and max players; a retried submit can't publish twice. Atmosphere was removed in Stage 10 (decision-log A13). |
| ✅ | FR-06 Game editing | Implemented | Organizer only, until the game starts; a stale tab can't silently overwrite a newer save. |
| ✅ | FR-07 Game details | Implemented | Details, organizer, player list, spots left, capacity and status (open / full / started). Visitors see counts only. |
| ✅ | FR-08 Join and leave | Implemented | Join while spots are open, leave (with confirmation) before the start; organizers count as a player and can't leave. |
| ✅ | FR-09 Capacity management | Implemented | Enforced in the database under a row lock: exactly one of 20+ simultaneous requests gets the last spot. |
| ✅ | FR-10 Game-room messaging | Implemented (Stage 11) | `/games/[id]/room`: current players (including the organizer) read and send saved messages; new ones appear within about 4 seconds without reloading; older messages load in pages; plain text only; a retried send posts once. Posting closes at the start; history stays readable. Nonparticipants and players who left get no messages; the messages table can't be read or written directly. Message reporting comes with FR-12. |
| ✅ | FR-11 My Games | Implemented | Upcoming games you host or joined, once each, with a Hosting view; reflects joins, leaves, edits and starts at once. |
| ⏳ | FR-12 Content reporting and moderation | **Pending** | Not built. `/admin/reports` checks the administrator role and shows a labelled placeholder; there is no Report button yet. |

## Quality requirements (NFR)

| | Requirement | Status for this release |
|---|---|---|
| 🟡 | NFR-01 Responsive design | Create → discover → join → My Games → leave passes at 375, 768, 1024 and 1440 px. The message-room screen is implemented; responsive evidence remains part of Stage 13 acceptance. |
| ⏳ | NFR-02 Performance (25 users, 95% < 2 s; pages < 3 s) | **Pending**, not run. Needs a load test against a representative deployment. |
| ⏳ | NFR-03 Availability during demos | **Pending**: needs a deployment and once-per-minute health checks during the demo sessions. `/api/health` and `/api/health/ready` exist. |
| ⏳ | NFR-04 Usability study (3 team members, decision-log A14; originally 5 students) | **Pending** (Stage 13). No results have been collected or invented. |
| 🟡 | NFR-05 Accessibility | Existing workflow checks pass; the message room has labels, keyboard controls, plain text and live updates. A dedicated axe/manual screen-reader pass remains for Stage 13. |
| 🟡 | NFR-06 Security and authorization | Existing operations and Stage 11 message authorization (default-deny table, participant-only RPCs) are covered locally. Reporting authorization remains pending with FR-12; final acceptance still needs the complete matrix. |
| ✅ | NFR-07 Data integrity and concurrency | Exactly 1 of 20 (and of 25) simultaneous final-slot joins succeeds, never over capacity; 58 of 58 cross-view checks agree (details, discovery, My Games, committed rows). |
| 🟡 | NFR-08 Reliability (20 runs, 3 accounts) | The prior workflow has 20 passing runs; Stage 11 adds persisted/retry-safe messaging. The fixed three-account end-to-end acceptance run remains pending. |
| ⏳ | NFR-09 Browser compatibility | **Pending**: only Playwright's Chromium 158 was used. Real Chrome, Edge, Firefox and Safari have not been tested. |
| 🟡 | NFR-10 Maintainability and testability | Lint, typecheck and build clean; 431 unit, 240 database and 149 browser tests pass (Stage 11, 2026-11-28). Messaging has database and browser tests but no coverage figure yet (Stage 13). |
| ⏳ | NFR-11 Cost ($0 hosted, free plans) | **Pending**: staging runs on free plans only (Supabase Free, Vercel Hobby, Resend Free, Student Pack domain free for the first year), but the billing dashboards haven't been reviewed yet (Stage 14b). No paid AI service is used at runtime. |

## Also not in this release

- Production deployment: Stage 14b. Staging is deployed (Stage 14a). Real email delivery (decision-log A10) works on staging, but cpp.edu currently files the emails as spam; open in the Stage 14a handoff.
- Game cancellation by the organizer (decision-log A05), and notifications when a game you joined is edited.
- Everything the requirements' scope boundary excludes (friends, feeds, reservations, calendar sync, push notifications, direct messages, rankings, native apps).
