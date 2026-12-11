# Bronco Pickup — Build and Deployment Guide

CS 4800.02 Software Engineering · Fall 2026 · Final-project package, 2026-12-10

How to build and run Bronco Pickup on your own computer, how to run its tests, and how the hosted app at `https://broncopickup.me` is deployed and kept running. It brings together the repository's `README.md`, `app/README.md` and `docs/deployment-runbook.md` (the full hosted procedure, with every dashboard setting).

**No secret values appear in this guide.** Local keys are generated into `app/.env.local` (never committed); hosted keys and passwords live only in the service dashboards.

## Part 1: run it locally

### What you need

| Tool | Version | Notes |
|---|---|---|
| Node.js | 24 LTS (the app refuses other major versions) | includes npm 11; `app/.nvmrc` says `24` |
| Docker Desktop | running | the local Supabase stack (PostgreSQL, Auth, Storage, test inbox) runs in containers |
| Free ports | 54320–54329 and 3000 | Supabase local services and the app |

Windows, macOS and Linux all work. All commands run in a terminal from the `app` folder.

### Build and start

1. Get the source: unzip the source ZIP (or clone the repository), then open a terminal in `bronco-pickup/app`.
2. Install the exact dependency versions from the lockfile:

   ```
   npm ci
   ```

3. Start Docker Desktop, wait until it's running, then start the local Supabase stack. The first run downloads the images (several minutes) and applies all 14 migrations to a fresh database:

   ```
   npm run db:start
   ```

4. Write `app/.env.local` with the local stack's URL and keys and a random demo password (it never overwrites an existing file):

   ```
   npm run env:local
   ```

5. Optional demo data: four accounts and eleven upcoming games, labelled "(local demo)":

   ```
   npm run db:seed
   ```

6. Start the app and open http://localhost:3000:

   ```
   npm run dev
   ```

   For a production build instead: `npm run build`, then `npm start`.

**Try it:** sign in as `demo-organizer-a@cpp.edu`, `demo-student-b@cpp.edu`, `demo-student-c@cpp.edu` or `demo-admin-d@cpp.edu` (administrator) with the `LOCAL_SEED_PASSWORD` from `app/.env.local`, or register any address ending exactly in `@cpp.edu`. Locally no real email is sent: confirmation and reset emails arrive in the test inbox at http://127.0.0.1:54324.

### Run the tests

From `app/`, with the local stack running:

| Command | What it does |
|---|---|
| `npm run check` | Lint (0 warnings allowed), typecheck, unit tests, production build |
| `npm run test:db` | Database integration tests: row-level security, every RPC, the 20-student final-slot race |
| `npx playwright install chromium` | Once, before the first browser-test run |
| `npx playwright test` | Browser tests against a production build on port 3100 |
| `npm run test:coverage` | Unit tests with coverage |

The tests create and remove their own throwaway accounts. The same three commands run in CI (GitHub Actions, `.github/workflows/ci.yml`) on every pull request and push.

### Other scripts

| Command | What it does |
|---|---|
| `npm run db:stop` / `npm run db:status` | Stop the stack / show its URLs |
| `npm run db:reset` | Rebuild the local database from the migrations (deletes local data) |
| `npm run db:types` | Regenerate `src/data/database.types.ts` after a schema change |

### Troubleshooting

- `npm run db:start` fails: Docker Desktop isn't running, or another Supabase project uses the ports (`npx supabase stop --all`).
- "Accounts are unavailable", or `/api/health/ready` shows `supabase_config: missing`: `app/.env.local` is missing or stale. Run `npm run env:local -- --force`.
- `npm ci` refuses the Node version: install Node 24.
- Demo sign-in fails after a reset: run `npm run db:seed` again.

## Part 2: the hosted deployment

### What runs where

| Service | Plan | Role | Settings that matter |
|---|---|---|---|
| Vercel | Hobby | Builds and hosts the Next.js app | Project `bronco-pickup-staging`; Root Directory `app`; Node.js 24.x; production branch `main`; Ignored Build Step "Only build production"; **Function Region `pdx1`** (Portland, next to the database) |
| Supabase | Free | PostgreSQL, Auth, Storage | Project `bronco-pickup-staging`, region `us-west-2`; Data API on; automatic grants and RLS for new tables off |
| Resend | Free | SMTP for Supabase Auth emails | Sender `no-reply@broncopickup.me` |
| Namecheap | GitHub Student Developer Pack | Domain `broncopickup.me` | `@` A record and `www` CNAME to Vercel; Resend's SPF, DKIM and DMARC records |

Production is the staging environment under its own address (decision-log A18): `https://broncopickup.me` and `https://bronco-pickup-staging.vercel.app` serve the same deployment and database.

### Environment variables

| Where | Variable | Value |
|---|---|---|
| Vercel (Production) | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| Vercel (Production) | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the project's `sb_publishable_…` key |
| Vercel (Production) | `NEXT_PUBLIC_SITE_URL` | `https://broncopickup.me` (no trailing slash) |
| Not on Vercel, on purpose | `SUPABASE_SECRET_KEY`, `LOCAL_SEED_PASSWORD`, the Resend API key | test and set-up scripts only; the Resend key lives only in Supabase's SMTP settings |

`NEXT_PUBLIC_*` values are built into the pages: after changing one, redeploy.

### First-time set-up (order)

The runbook (`docs/deployment-runbook.md`) has every click and value. In short:

1. **Domain:** register it through the Student Developer Pack.
2. **Resend:** add the domain, add its DNS records (SPF, DKIM, plus DMARC `v=DMARC1; p=none;`), verify, create a sending-only API key.
3. **Supabase project:** Free plan, West US region, strong database password kept in a password manager.
4. **Push the migrations** from `app/`:

   ```
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

   Never run `db reset`, `config push` or the seed script against the hosted project.
5. **Vercel project:** import the GitHub repository with Root Directory `app` and the three variables above; Node.js 24.x; "Only build production"; Function Region `pdx1`, then redeploy. Don't add Vercel's Supabase integration (it would copy server keys into Vercel).
6. **Supabase Auth:** Site URL and redirect URLs (`https://broncopickup.me/**`); email confirmation on; minimum password length 8; the "Before User Created" hook `app_private.hook_before_user_created`; the confirmation and reset templates from `app/supabase/templates/`; custom SMTP `smtp.resend.com:465`, user `resend`.
7. **Smoke test** in a private window: health endpoints, a refused non-`cpp.edu` sign-up, a real confirmation and reset email, then the two-student workflow.
8. **Production address:** add `broncopickup.me` in Vercel (redirect `www`), point the DNS records at Vercel, set `NEXT_PUBLIC_SITE_URL`, redeploy, and add the address to Supabase's URL configuration.
9. **Administrator:** run `select app_private.set_administrator('<email>', true);` in the Supabase SQL editor (owner only; not reachable through the API).

### Check it from outside

```
nslookup broncopickup.me 1.1.1.1
curl.exe -sI https://www.broncopickup.me/
curl.exe -s -D - https://broncopickup.me/api/health/ready
```

Expect Vercel's address, a `307` from `www` to `https://broncopickup.me/`, and `200` with `"status":"ready"` and `::pdx1::` in the `x-vercel-id` header.

### Deploying changes

- **App:** merging to `main` deploys automatically. On the Hobby plan with a private repository, only commits authored by the Vercel account owner (`cristiangramada`) deploy on their own; otherwise redeploy from the Vercel dashboard. Check the deployment after every merge.
- **Database:** after a pull request with a new migration is merged, run `npx supabase db push --remote --dry-run` and then `npx supabase db push --remote` from an up-to-date `main`. Migrations are forward-only: fix a bad one with a new migration, never by editing a pushed one.

### Before a demonstration (NFR-03)

1. A day or two before: open the site and sign in (Supabase pauses a Free project after 7 days without activity; restoring it is free).
2. Right before: run the full three-account workflow on `https://broncopickup.me` (create a tennis game, two students join, messages both ways, My Games, a report, a leave).
3. During the 30 minutes, from `app/`:

   ```
   $env:BP_UPTIME_URL = "https://broncopickup.me"; $env:BP_UPTIME_OUT = "$HOME\bronco-uptime"
   node scripts/uptime/check.mjs
   ```

   It checks `/api/health/ready` 31 times (minute 0 to minute 30) and exits 0 only if all passed.

### Rollback and recovery

- **App:** Vercel → Deployments → the last good deployment → Instant Rollback.
- **Database:** the Free plan has no backups. Roll forward with a fixing migration; export anything needed from the SQL editor before risky manual changes.

### Cost (NFR-11)

All services are on free plans; billing was reviewed on 2026-12-10 and showed $0 everywhere (`docs/acceptance-report.md` → NFR-11). The domain's auto-renew is off; it expires on 2027-11-29.
