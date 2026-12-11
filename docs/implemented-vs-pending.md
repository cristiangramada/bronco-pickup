# Bronco Pickup — implemented versus pending (final project)

As of 2026-12-10 (Stage 13 done; Stage 14b: production at `https://broncopickup.me`). Requirement wording: [`../functional-requirements.md`](../functional-requirements.md). Evidence and measured results: [`acceptance-report.md`](acceptance-report.md). Everything below was run on a local Supabase stack (Docker) with a production build of the app, unless it says staging. **Production** runs at `https://broncopickup.me` (Stage 14b; it is the Stage 14a staging environment under its own address, decision-log A18, so `https://bronco-pickup-staging.vercel.app` shows the same app and data). A three-account workflow passed there on 2026-12-10 ([`phase-handoffs/stage-14b.md`](phase-handoffs/stage-14b.md)). Nothing has been submitted to Canvas yet.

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
| ✅ | FR-12 Content reporting and moderation | Implemented (Stage 12) | Students report games and messages they can read; administrators review them at `/admin/reports` and dismiss or remove. A removed message leaves open rooms; a removed game leaves details and discovery. Checked on production on 2026-12-10 (report → dismiss). |

## Quality requirements (NFR)

| | Requirement | Status for this release |
|---|---|---|
| ✅ | NFR-01 Responsive design | The whole workflow including the game room passes at 375, 768, 1024 and 1440 px (Stage 13), and on a real iPhone in Safari. |
| ✅ | NFR-02 Performance (25 users, 95% < 2 s; pages < 3 s, judged at 95% per decision-log A17) | Staging load test (Stage 13): every request group within 2 s for ≥ 95%; page loads 29/30 within 3 s in runs 2 and 3. The one slow load (first request at the burst start) is reported. |
| ✅ | NFR-03 Availability during demos | Test session 1 on production (2026-12-10, Stage 14b): 31/31 once-a-minute checks of `/api/health/ready` succeeded, after a passing three-account workflow. No live demo in the final project (recorded presentation instead); `app/scripts/uptime/check.mjs` and the runbook cover one if it's scheduled. |
| — | NFR-04 Usability study | **Out of scope** for the final project (decision-log A16). No usability results were collected or invented. |
| 🟡 | NFR-05 Accessibility | 0 serious/critical axe findings on every workflow screen, including the room and moderation screens; keyboard-only runs pass (Stage 13). No manual screen-reader pass. |
| ✅ | NFR-06 Security and authorization | Database authorization tests for every operation, including messaging and moderation; cache isolation covers the room and admin page; no secrets in browser code (Stage 13). |
| ✅ | NFR-07 Data integrity and concurrency | Exactly 1 of 20 (and of 25) simultaneous final-slot joins succeeds, never over capacity; 58 of 58 cross-view checks agree (details, discovery, My Games, committed rows). |
| ✅ | NFR-08 Reliability (20 runs, 3 accounts) | 20/20 consecutive three-account runs with messages, account switches and report → removal (Stage 13). |
| ✅ | NFR-09 Browser compatibility (Chrome, Edge, Safari per decision-log A15) | Real Chrome and Edge pass the workflow; Safari passes on macOS and iPhone. Firefox not tested (A15). |
| ✅ | NFR-10 Maintainability and testability | Lint, typecheck and build clean; all suites pass; every critical module ≥ 80% statements, messaging 96.7% combined (Stage 13). |
| ✅ | NFR-11 Cost ($0 hosted, free plans) | Billing reviewed 2026-12-10 (Stage 14b): Supabase Free with spend cap ($0.00 invoices), Vercel Hobby, Resend $0/mo, domain free with auto-renew off; usage far inside the free plans. No paid AI service at runtime. |

## Also not in this release

- Separate production data: production shares the staging database (decision-log A18), so earlier test games stay visible. Real email delivery (decision-log A10) works, but cpp.edu has filed the emails as spam since Stage 14a; testers should check Junk.
- Database backups: the Supabase Free plan has none (checked 2026-12-10).
- Game cancellation by the organizer (decision-log A05), and notifications when a game you joined is edited.
- Everything the requirements' scope boundary excludes (friends, feeds, reservations, calendar sync, push notifications, direct messages, rankings, native apps).
