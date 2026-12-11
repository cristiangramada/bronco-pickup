# Bronco Pickup — Release Notes

CS 4800.02 Software Engineering · Fall 2026

## Version 1.0 — final project release (2026-12-10)

**Live at `https://broncopickup.me`.** Source: `main` of `cristiangramada/bronco-pickup` after PR #26 and the final-package pull request; database at migration `20261128120000_reporting_moderation.sql` (14 migrations).

Bronco Pickup lets Cal Poly Pomona students create, find and join pickup games, talk with the other players in a game room, and see their upcoming games in one place. This release completes all twelve functional requirements.

### New since the Assignment 2 initial release

- **Game-room messaging (FR-10, Stage 11, Jennifer, PR #19).** Every game has a private room at `/games/[id]/room` for its current players, organizer included. Messages are saved and appear for the others within about 4 seconds without reloading; older messages load in pages; text is shown as plain text; a retried send never posts twice. Posting closes when the game starts; history stays readable. Players who leave lose access at once.
- **Reporting and moderation (FR-12, Stage 12, Garrison, PR #21).** Students can report a game or a message with a reason, once per item. Administrators review reports at `/admin/reports`, see the reported content, and dismiss the report or remove the content after a confirmation. A removed message disappears from open rooms; a removed game disappears from discovery, details and My Games.
- **Atmosphere removed (Stage 10, Jennifer, PR #17).** Games no longer have a Casual/Competitive atmosphere; discovery keeps five filters (sport, date, location, skill level, open spots). Team decision, decision-log A13.
- **Hosted app (Stages 14a and 14b, Cristian, PRs #20 and #25).** Vercel Hobby with functions in Portland (`pdx1`), Supabase Free in `us-west-2`, email through Resend from `no-reply@broncopickup.me`, the domain `broncopickup.me` with HTTPS. Real confirmation and password-reset emails are sent to `@cpp.edu` inboxes.
- **Final acceptance (Stage 13, Garrison and Cristian, PRs #23 and #24).** A load test with 25 simultaneous users, real-browser runs in Chrome, Edge and Safari (macOS and iPhone), 20 consecutive three-account workflow runs, messaging test coverage, and an availability check script (`app/scripts/uptime/check.mjs`, Stage 14b).

### Everything in this release

| Area | What students can do |
|---|---|
| Accounts (FR-01) | Register with an address ending exactly in `@cpp.edu`, confirm by email, sign in, sign out, reset a forgotten password |
| Profiles (FR-02) | Display name, short bio, preferred sports with a skill level each, optional photo (re-encoded, shown to signed-in students only) |
| Discover (FR-03, FR-04) | Browse upcoming games; search by title, sport or location; filter by sport, campus date, location, skill level and open spots; share the URL of a search |
| Create and edit (FR-05, FR-06) | Create a game with title, sport, description, date and time (campus time), location, skill level and max players (2–30); the organizer edits it until it starts |
| Game details (FR-07) | Full details, organizer, player list, spots left and status (open, full, started); visitors see counts only |
| Join and leave (FR-08, FR-09) | Join while there's room, leave (with confirmation) before the start; capacity holds even when many students press Join at once |
| Game room (FR-10) | Messages with the other players, as above |
| My Games (FR-11) | Every upcoming game you host or joined, once each, with a Hosting view |
| Moderation (FR-12) | Report games and messages; administrators review and resolve reports |

### Quality

- 464 unit, 248 database and 155 browser tests pass; CI passed on `main` at `890d9a2` (2026-12-10).
- 20 of 20 consecutive three-account workflow runs; exactly one of 20 simultaneous last-spot joins succeeds.
- 0 serious or critical automated accessibility findings at 375, 768, 1024 and 1440 px; keyboard-only workflow passes.
- Load (25 simultaneous users): every request group within 2 s for at least 95% of requests; 29 of 30 page loads within 3 s (decision-log A17).
- Availability: 31 of 31 once-a-minute checks over a 30-minute session on production.
- Cost: $0 on every service.

Details: Test Plan and Results; `docs/acceptance-report.md`.

### Known issues and limitations

- **Email at cpp.edu may land in Junk.** SPF, DKIM and DMARC pass; the new domain has no sending reputation yet. Check the Junk folder for the confirmation email.
- **The first page load during a sudden burst of 25 users** took 7.8–9.4 s in each load test (likely a Vercel cold start; not proven). Other loads took under 3 s.
- **Production shares the staging database** (decision-log A18), so earlier test games are visible.
- **No backups** on the Supabase Free plan; the project pauses after 7 days without activity until restored from the dashboard.
- **Not tested:** Firefox (A15), a usability study (A16), a manual screen-reader pass.
- From Stage 12: the Report button also shows on a student's own messages; there is no screen for already-resolved reports.

### Not in this release

Game cancellation (decision-log A05); notifications when a joined game is edited; and everything the requirements' scope boundary excludes: official university sign-in, friends and feeds, facility reservations, calendar sync, push notifications, direct messages, rankings, native apps.

### Upgrade notes

Migrations added after the initial release, applied in order by `supabase db push`: `20261123100000_remove_atmosphere.sql` (drops `games.atmosphere`; `list_games` now takes 10 arguments), `20261127120000_game_room_messages.sql`, `20261128120000_reporting_moderation.sql`. No data migration is needed.

## Version 0.9 — Assignment 2 initial release (2026-11-08)

Ran locally only (Supabase in Docker); no hosted deployment. Stages 1–9, by Cristian (Stages 1–2 committed before the pull-request workflow; Stages 3–9 through PRs #2–#15):

- Stage 1: Next.js app shell, accessible responsive layout.
- Stage 2: database schema, row-level security, join/leave functions with row locks, 20-way race tests.
- Stage 3: register, confirm, sign in, sign out, reset (exact `@cpp.edu`).
- Stage 4: profiles and avatars.
- Stage 5: create and edit games (campus time, safe retries, version conflicts).
- Stage 6: discovery, search, six filters (atmosphere included), game details.
- Stage 7: join and leave, capacity enforced by the database.
- Stage 8: My Games (upcoming and hosting).
- Stage 9: quality pass (four widths, accessibility, security, coverage) and the Assignment 2 package.

FR-10 (messaging) and FR-12 (moderation) were placeholders, labelled pending.
