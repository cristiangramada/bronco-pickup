# Bronco Pickup database — environment and security guide

Everything here is defined by the migrations in `migrations/` and rebuilt from empty with
`npm run db:reset`. Run commands from `app/`.

## Local environment

1. Start Docker Desktop.
2. `npm run db:start` — first run downloads the Supabase images (several GB).
3. `npm run db:status` — copy `API_URL`, `PUBLISHABLE_KEY` and `SECRET_KEY` into `app/.env.local`
   as `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`.
   `.env.local` is gitignored. These local keys are only valid for your own containers.
4. `npm run test:db` — integration tests (local stack only; they refuse any other target).
5. Optional demo data: set `LOCAL_SEED_PASSWORD` in `.env.local`, then `npm run db:seed`.

| Script | What it does |
|---|---|
| `db:start` / `db:stop` | Start / stop the local stack |
| `db:reset` | Drop the local database and apply every migration from empty (local only) |
| `db:types` | Regenerate `src/data/database.types.ts` after a schema change |
| `db:seed` | Local-only demo accounts and time-relative games (see below) |
| `test:db` / `test:db:coverage` | Database integration tests |

Local services: API `http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323`, Mailpit test inbox
`http://127.0.0.1:54324` (confirmation emails land here, nothing is sent out).

## Security model (what the tests prove)

- **RLS on every table.** Default Supabase grants are revoked (also for future objects); each role
  gets only what it needs. `service_role` has no table privileges at all.
- **Visitors** (publishable key, no session): read reference data, read active games' public columns
  (no `organizer_id`), call `get_game` and `list_games` (counts only, A03) and `health_check`.
  Nothing else.
- **Students** (confirmed `@cpp.edu` session): read/update only their own profile's editable columns
  (`display_name`, `avatar_path`, `bio`, `preferred_sports`, `skill_levels`); read their own
  membership rows; call `create_game`, `update_game`, `join_game`, `leave_game`, `ensure_profile`
  and `list_my_games` (Stage 8: their own upcoming hosted and joined games; it takes no user id).
  No direct inserts/updates/deletes on games or participations.
- **Messages and reports**: tables exist with constraints; no grants or policies yet (default deny)
  until the messaging and moderation phases add tested policy paths.
- **Locking protocol**: every membership/capacity operation locks the game row first
  (`select … for update`). Triggers repeat the capacity, lifecycle and organizer checks for any
  writer, including the database owner.
  `join_game`/`leave_game` check the start time with `clock_timestamp()` once they hold the lock
  (Stage 7), so a call that waited past kickoff is refused.
- **Message permission** (Stage 7, D08): `app_private.can_read_game_messages` /
  `can_post_game_message` read the caller's current membership on every call, so leaving revokes
  access in the same commit. Not executable by API roles until phase 10 uses them in policies.
- **Avatars** (Stage 4): private `avatars` bucket. Confirmed students can read; visitors never can.
  - The app validates uploads (JPEG/PNG/WebP, 2 MiB, real image content) and stores only a
    re-encoded, metadata-free 512×512 WebP.
  - Storage accepts only `image/webp` objects named `<own user id>/<uuid>.webp`, at most 3 per
    student, and never overwrites one.
  - `profiles.avatar_path` must name an existing object in the student's own folder.
  - Storage blocks SQL deletes of stored objects; delete them through the Storage API.

## Email eligibility (D01/A01)

Two layers, both in the migrations:

1. Auth hook `app_private.hook_before_user_created` — rejects any address whose domain is not
   exactly `cpp.edu` with a readable 403. Enabled locally in `config.toml`.
2. Trigger on `auth.users` (insert or email change) — the database refuses ineligible emails even if
   the hook is not configured.

Email confirmation is required (`enable_confirmations = true`); unconfirmed users cannot sign in, and
the RPCs re-check confirmation and domain on every call.

## Email links (Stage 3)

Local email goes to Mailpit (http://127.0.0.1:54324). Templates live in `supabase/templates/` and are
wired up in `config.toml`. Both link to `{{ .SiteURL }}/auth/confirm?token_hash=…&type=…&next=…`:
opening the link changes nothing until the student presses the button on that page. A password
reset link also sets a 15-minute, httpOnly marker cookie in that browser, which `/reset-password`
requires; Supabase records both kinds of link as the same sign-in method, so the session alone can't
tell them apart.

## Hosted Supabase project (when the team authorizes one)

`config.toml` only configures the local stack. On a hosted project, in the dashboard:

1. Apply migrations with `npx supabase link` + `npx supabase db push` (only to the team's
   authorized dev project).
2. **Auth > Hooks**: enable "Before User Created" → Postgres function
   `app_private.hook_before_user_created`.
3. **Auth > Providers > Email**: confirm email ON, minimum password length 8 (A09: 8–72).
   Configure custom SMTP as described in "Hosted email (A10)" below.
4. **Auth > URL configuration**: Site URL = the deployment origin (the same value as
   `NEXT_PUBLIC_SITE_URL`). Redirect URLs: `<origin>/**` so a registration can carry its return path
   (the app re-checks every `next` path and keeps only safe local ones).
5. **Auth > Email Templates**: paste `supabase/templates/confirmation.html` into "Confirm signup" and
   `supabase/templates/recovery.html` into "Reset password" (subjects are in `config.toml`). The
   default templates send a `?code=` link that only works in the browser that registered; ours link
   to `/auth/confirm` with a one-time token hash and a button, so they work on any device and mail
   scanners that pre-open links can't use them up. `/auth/callback` still handles `?code=` links as
   a fallback.
6. Keep the provider's default rate limits (the local config raises them for tests only).
7. Never put the secret key in Vercel's `NEXT_PUBLIC_*` variables or any browser code.

## Hosted email (A10)

Resend free tier as custom SMTP, sending from a student-pack domain. Order of steps:

1. Claim a free domain through the GitHub Student Developer Pack (education.github.com/pack).
2. In Resend, add the domain and create the DNS records it lists (SPF/DKIM) at the registrar.
   Wait until Resend shows the domain as verified.
3. Create a Resend API key with sending access only.
4. Supabase dashboard > **Auth > SMTP settings**: enable custom SMTP with the host, port and
   username from Resend's SMTP page; the password is the API key. Sender: `no-reply@<domain>`,
   name "Bronco Pickup".
5. **Auth > Rate limits**: the email limit starts at 30 per hour after custom SMTP; raise it only
   if a usability session needs more.
6. Send confirmation and password-reset emails to at least two real `@cpp.edu` inboxes, and check
   delivery and spam placement before any demo.

The API key lives only in the Supabase dashboard, never in the repo, `.env` files or Vercel.
Fallback, if the domain or Resend isn't available: Gmail SMTP with an app password on a new
team-owned Gmail account.

## Administrator provisioning (D09)

Administrator status is never taken from signup metadata or profile edits. The only path is the
owner-only function, run in the Supabase SQL editor (hosted) or psql (local) by the database owner:

```sql
select app_private.set_administrator('someone@cpp.edu', true);   -- grant
select app_private.set_administrator('someone@cpp.edu', false);  -- revoke
```

It is not exposed through the API (private schema, no grants), and a trigger rejects role changes
made any other way, including plain SQL `update` statements.

## Local demo accounts (`npm run db:seed`)

Four accounts marked "(local demo)" — `demo-organizer-a@cpp.edu`, `demo-student-b@cpp.edu`,
`demo-student-c@cpp.edu`, `demo-admin-d@cpp.edu` (administrator) — with the password from
`LOCAL_SEED_PASSWORD`. They exist only in the local Auth container. Four upcoming games are created
relative to today through the real RPCs. The script refuses non-local targets and prints no secrets.
Re-running on the same day is idempotent; `npm run db:reset && npm run db:seed` starts fresh.
