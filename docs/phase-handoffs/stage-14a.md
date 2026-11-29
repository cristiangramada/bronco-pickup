# Stage 14a Handoff — Staging deployment

Date: 2026-11-28 · Owner: `cristiangramada` · Phase prompt: `implementation-prompts/13-deployment-and-handoff.md` (deployment parts, items 1–3 and the staging runbook parts of 4–5) · Branch: `docs/stage-14a-staging` (from `main` at `9420a64`) · Status: **complete, waiting for the owner's review**

## Completed work

A hosted staging copy of the app from `main` at `9420a64` (Stages 1–11). No application code changed.

- **Staging URL:** `https://bronco-pickup-staging.vercel.app`
- **Database:** hosted Supabase project `bronco-pickup-staging` (Free plan). All 13 migrations applied with `supabase db push --remote`, up to `20261127120000_game_room_messages.sql`. No seed data, no `db reset`, no `config push`.
- **Auth:** Site URL and redirect URL set to the staging origin; email confirmation on; minimum password 8; "require current password when updating" off (the reset flow sets a new password without the old one); anonymous sign-ins and manual linking off; the `app_private.hook_before_user_created` hook enabled; the Stage 3 confirmation and reset templates and subjects in place.
- **Email (decision-log A10):** Resend free plan as Supabase custom SMTP, sender `no-reply@broncopickup.me`. The domain `broncopickup.me` was claimed free through the GitHub Student Developer Pack (Namecheap) and verified in Resend (DKIM, SPF and DMARC records).
- **Hosting:** Vercel Hobby project `bronco-pickup-staging`, Root Directory `app`, Node.js 24.x, production branch `main`, "Only build production". Three environment variables, all browser-safe: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`. The secret key isn't on Vercel; the app uses it only in test and setup scripts.
- **Runbook:** `docs/deployment-runbook.md`: plan limits checked 2026-11-28, environment inventory without secret values, setup order with exact dashboard settings, migrations, keeping staging awake, deploying new code, rollback.

### Files

- New: `docs/deployment-runbook.md`, this handoff.
- Changed: `docs/progress-checklist.md`, `docs/roadmap.md`, `docs/requirements-traceability.md`, `docs/implemented-vs-pending.md`.
- Migrations: none new. The existing 13 were applied to the hosted staging project `bronco-pickup-staging` (and remain on the local stack as before).

## Decisions and deviations

- **Website address:** staging uses Vercel's free `bronco-pickup-staging.vercel.app`. `broncopickup.me` is kept as the production address for Stage 14b (owner decision, 2026-11-28); for now it only sends email. Its `@`/`www` records still point at GitHub Pages (Namecheap's default).
- **No Vercel Supabase integration:** it would create a separate Supabase project and copy server keys, including the secret key, into Vercel.
- **Preview deployments off** ("Only build production"): pull requests don't build previews with no database configured, and no preview points at staging data.
- **Resend uses CNAME records** for its sending subdomain (`send`, `rsend`) rather than the MX/TXT pair the earlier guide described; the runbook follows what Resend shows.
- No decision-log entry or contract change.

## Validation

Run 2026-11-28 (evening, Pacific time) against the hosted staging environment.

| Check | Result |
|---|---|
| `npx supabase db push --remote --dry-run` | listed exactly the 13 migrations, no seeds, no roles |
| `npx supabase db push --remote` | 13/13 applied, no errors |
| `npx supabase migration list --remote` | 13/13 local and remote match |
| Staging schema vs. local types (`supabase gen types --linked`, compared by table/column/function) | same 8 tables, columns and 11 functions; one formatting difference from a newer generator (`NonNullable<Json>`) |
| `GET /api/health` / `GET /api/health/ready` | 200 `ok` / 200 `ready`, database `ok` |
| `/games`, `/register` · `/my-games` signed out | 200 · 307 to `/sign-in?next=%2Fmy-games` |
| Browser scripts loaded by `/games` (10 files) | no secret key, no `service_role` |
| Auth API sign-up with `@example.com` and `@student.cpp.edu` | both refused, 403 "Use your @cpp.edu email address to register." |
| Auth settings (`/auth/v1/settings`) | email on, sign-up on, auto-confirm off, anonymous off |
| Visitor reading `public.messages` through the Data API | refused: permission denied |
| Register, confirm, sign in with Cristian's real `@cpp.edu` inbox | worked. The confirmation email was **quarantined** by cpp.edu (Microsoft Defender) and had to be released |
| Password reset with the same inbox | worked. The reset email landed in **Junk** |
| Message headers of the reset email | SPF pass, DKIM pass (`broncopickup.me`), DMARC pass, compauth pass; Microsoft verdict `CAT:SPM`, `SCL:5`, `BCL:0` |
| Two-account workflow (Cristian as A, a teammate's real `@cpp.edu` account as B), reported by the owner | all passed: A creates a game; B finds it on Discover; B's room URL says "Participants only" before joining; B joins; both exchange messages in the room without reloading; My Games shows it for both; B leaves and the room says "Participants only" again |
| Staging data after the workflow (`list_games` as a visitor) | one game, 1/8 players (B left), status open |

`npm run check`, `npm run test:db` and `npx playwright test` weren't re-run: this stage changed no code. CI runs them on the pull request.

**Not verified:**

- **Email lands in the inbox (A10): not met yet.** Both emails arrived and worked, but cpp.edu filed them as spam. Authentication passes, so this is the reputation of a domain registered the same day, not a configuration error.
- The teammate's own confirmation email: it arrived (they confirmed and signed in), but which folder it reached and the browsers used weren't recorded.
- Avatars upload, profile editing and game editing on staging; mobile and accessibility checks on the hosted site (Stage 13).
- NFR-03 uptime checks, NFR-11 billing review and hosted performance: Stage 14b and Stage 13.

## Open issues

- **Email deliverability at cpp.edu.** Mark the emails "Not junk" and add `no-reply@broncopickup.me` to Safe senders; re-test in about a week. If they still land in Junk before Stage 13's usability sessions, switch Supabase SMTP to the A10 Gmail fallback (settings only). Until then, tell testers to check Junk and quarantine.
- **Vercel Hobby and teammates' merges:** with a private repository, only commits authored by `cristiangramada` deploy automatically. If Garrison merges Stage 12, the deploy is blocked until Cristian redeploys (see the runbook).
- **New migrations aren't automatic:** Stage 12's migration must be pushed to staging with `npx supabase db push --remote` after it merges, or the deployed code will call functions staging doesn't have.
- **Supabase pauses after 7 days idle.** Use staging every few days until Stage 13 is done, or restore it from the dashboard (free).
- **Email limits for Stage 13:** Resend free allows 100 emails a day; Supabase allows about 30 auth emails an hour. The 25-user load test should use accounts created ahead of time, not 25 sign-ups at once.
- No administrator exists on staging yet. Stage 12 testing needs one: `select app_private.set_administrator('<address>@cpp.edu', true);` in the staging SQL editor.

## How to review

1. Open `https://bronco-pickup-staging.vercel.app/api/health/ready`: `"status":"ready"`.
2. Register with your own `@cpp.edu` address (check Junk and quarantine for the email), confirm, and sign in.
3. Join "Fun game yippee" on Discover or create your own game, open the game room, send a message, check My Games, then leave.
4. Read `docs/deployment-runbook.md` and confirm the inventory matches the Supabase, Vercel and Resend dashboards.

## Next

- Stage 13 now has a hosted link for the load test and the usability sessions, once the email issue is settled or testers know to check Junk.
- Stage 12 (Garrison) works locally as before. After it merges: push its migration to staging, make sure the deploy isn't blocked, and add an administrator on staging.
- Stage 14b (production) will reuse the runbook, with its own Supabase project and the `broncopickup.me` address.
