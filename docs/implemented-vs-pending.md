# Bronco Pickup — implemented versus pending (Assignment 2 initial release)

As of 2026-11-24 (Stage 10 merged). Requirement wording: [`../functional-requirements.md`](../functional-requirements.md). Evidence and measured results: [`acceptance-report.md`](acceptance-report.md). Everything below was run on a local Supabase stack (Docker) with a production build of the app; **nothing is deployed** and nothing has been submitted to Canvas.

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
| ⏳ | FR-10 Game-room messaging | **Pending** | Not built. `/games/[id]/room` is a labelled placeholder. The database already derives message permission from current membership, and messages are closed to every API role until this is built. |
| ✅ | FR-11 My Games | Implemented | Upcoming games you host or joined, once each, with a Hosting view; reflects joins, leaves, edits and starts at once. |
| ⏳ | FR-12 Content reporting and moderation | **Pending** | Not built. `/admin/reports` checks the administrator role and shows a labelled placeholder; there is no Report button yet. |

## Quality requirements (NFR)

| | Requirement | Status for this release |
|---|---|---|
| 🟡 | NFR-01 Responsive design | Create → discover → join → My Games → leave passes at 375, 768, 1024 and 1440 px (no horizontal scroll, overlap, off-screen or clipped controls). The **message** step can't be tested until FR-10 exists. |
| ⏳ | NFR-02 Performance (25 users, 95% < 2 s; pages < 3 s) | **Pending**, not run. Needs a load test against a representative deployment. |
| ⏳ | NFR-03 Availability during demos | **Pending**: needs a deployment and once-per-minute health checks during the demo sessions. `/api/health` and `/api/health/ready` exist. |
| ⏳ | NFR-04 Usability study (3 team members, decision-log A14; originally 5 students) | **Pending** (Stage 13). No results have been collected or invented. |
| 🟡 | NFR-05 Accessibility | Zero serious/critical axe findings (WCAG 2.0/2.1 A and AA, including contrast) on every screen of the workflow at four widths; keyboard-only run of the workflow with a visible focus indicator on every focused control; labels and image alternatives checked. Missing: the messaging screen; no manual screen-reader pass. |
| 🟡 | NFR-06 Security and authorization | Every implemented operation is refused to visitors and non-owners, including direct API/database calls, forged tokens, expired sessions and cross-account caching. **Message and report authorization** can't be tested until FR-10/FR-12 exist. |
| ✅ | NFR-07 Data integrity and concurrency | Exactly 1 of 20 (and of 25) simultaneous final-slot joins succeeds, never over capacity; 58 of 58 cross-view checks agree (details, discovery, My Games, committed rows). |
| 🟡 | NFR-08 Reliability (20 consecutive runs, 3 accounts) | 20 consecutive runs of create → discover → join → My Games → leave passed (two fresh accounts per run). Pending: the message step, and a run with exactly three fixed accounts. |
| ⏳ | NFR-09 Browser compatibility | **Pending**: only Playwright's Chromium 158 was used. Real Chrome, Edge, Firefox and Safari have not been tested. |
| 🟡 | NFR-10 Maintainability and testability | Lint, typecheck and build clean; all unit, database and browser tests pass; authentication, game creation, filtering, participation and My Games each ≥ 80% statement coverage. The **messaging** module doesn't exist yet. |
| ⏳ | NFR-11 Cost ($0 hosted, free plans) | **Pending**: no hosted services are in use yet (local only, $0). No paid AI service is used at runtime. Hosted billing is checked at deployment. |

## Also not in this release

- Deployment (Vercel + hosted Supabase) and real email delivery (decision-log A10): final project.
- Game cancellation by the organizer (decision-log A05), and notifications when a game you joined is edited.
- Everything the requirements' scope boundary excludes (friends, feeds, reservations, calendar sync, push notifications, direct messages, rankings, native apps).
