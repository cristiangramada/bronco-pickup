# Bronco Pickup — staging deployment runbook (Stage 14a)

How the hosted **staging** environment is built and kept running. Production (Stage 14b) will get its own section later. Holder of every account: Cristian (`cristiangramada`).

**No secret values go in this file, the repo, chat or handoffs.** Passwords, API keys and the database password live only in the service dashboards and the owner's password manager.

Plan terms were checked on 2026-11-28 (re-check before relying on them):

| Service | Plan | Limits that matter here |
|---|---|---|
| Supabase | Free | 2 active projects per organization; a project **pauses after 7 days without activity** (restore it from the dashboard; it is free); 500 MB database, 1 GB file storage |
| Vercel | Hobby (non-commercial) | Private repo: only commits by the Vercel account owner deploy automatically (see "Deploying new code") |
| Resend | Free | 100 emails/day, 3,000/month, up to 3 domains |
| Domain | GitHub Student Developer Pack | Free for the first year; renews at the registrar's normal price (decide before renewal) |

## Environment inventory (no secrets)

| Item | Value |
|---|---|
| Staging URL | `https://bronco-pickup-staging.vercel.app` |
| Vercel project | `bronco-pickup-staging` (Hobby, account `cristiangramada`); Root Directory `app`; Node.js 24.x; production branch `main`; Ignored Build Step "Only build production"; Function Region **Portland, USA (West) `pdx1`** (since 2026-12-05, Stage 13) |
| Supabase project | `bronco-pickup-staging` (Free, owner's organization); project ref `heiawjooyxhukzqwxccw`; region `us-west-2`; Postgres 17. Data API on, automatic grants and automatic RLS for new tables off |
| Resend | Free plan, owner's account; API key `supabase-staging` (sending access, `broncopickup.me` only), stored only in Supabase SMTP settings |
| Email sender | `no-reply@<domain>`, name "Bronco Pickup", via Resend SMTP |
| Sending domain | `broncopickup.me` (Namecheap, Student Pack, registered 2026-11-28; verified in Resend `us-east-1` the same day). Staging only sends email from it; the website address `broncopickup.me` is kept for production (Stage 14b, owner decision 2026-11-28). Its `@` A records and `www` CNAME still point at GitHub Pages (Namecheap's default) |
| Vercel environment variables (Production only) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` |
| Not on Vercel, on purpose | `SUPABASE_SECRET_KEY` (only test/setup scripts use it), `LOCAL_SEED_PASSWORD` (local only), the Resend API key (only in Supabase SMTP settings) |
| Migrations applied | all 14 files in `app/supabase/migrations/`, up to `20261128120000_reporting_moderation.sql` (pushed 2026-11-28 after PR #21). Update when new ones are pushed |
| Administrators | one staging administrator (the owner's `@cpp.edu` account), set 2026-11-28 with `app_private.set_administrator` in the SQL editor |

## Order

The domain is the slow part (Student Pack approval and DNS can take hours to days), so start it first; the rest can be done while you wait. Email confirmation works only after step 6.

1. Domain (Student Pack)
2. Resend account and domain verification
3. Supabase project
4. Push the migrations
5. Vercel project
6. Supabase Auth settings (URLs, hook, templates, SMTP)
7. Hosted smoke test

### 1. Domain

1. Make sure the Student Developer Pack is approved at `education.github.com/pack` (approval can take a few days).
2. Pick one of the pack's domain offers (for example Namecheap `.me` or `.TECH`/Name.com) and register a short name. Use registrar DNS (the default). Turn on the registrar's two-factor sign-in.

### 2. Resend

1. Sign up at `resend.com` (free plan).
2. **Domains → Add domain**: the domain from step 1. Region: North Virginia (`us-east-1`) is fine.
3. Resend lists DNS records (an MX and a TXT for SPF on a `send` subdomain, and a DKIM TXT `resend._domainkey`). Add each one exactly at the registrar's DNS page (host names without the domain part if the registrar adds it automatically).
4. Also add a DMARC record: TXT, host `_dmarc`, value `v=DMARC1; p=none;`. It helps delivery to Outlook/Gmail inboxes.
5. Press **Verify** in Resend; wait until every record shows "Verified".
6. **API Keys → Create API key**: permission "Sending access", domain: this domain. Copy it straight into Supabase in step 6 (or your password manager). Resend shows it only once.

### 3. Supabase project

1. `supabase.com/dashboard` → **New project**, organization on the Free plan.
2. Name `bronco-pickup-staging`; a **West US** region (staging is in `us-west-2`); generate a strong database password and keep it in your password manager.
3. If the form offers "Enable Data API", keep it on. If it offers "Automatically expose new tables and functions", turn it **off** (matches `auto_expose_new_tables = false` locally; the migrations set every grant explicitly anyway).
4. When it's ready: **Project Settings → General** shows the project ref; **Project Settings → API Keys** shows the publishable key (`sb_publishable_…`) and the project URL `https://<ref>.supabase.co`.

### 4. Push the migrations

In your own terminal, from `app/` (login opens the browser; type any code or password in the terminal, never in chat):

```powershell
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push --remote --dry-run
npx supabase db push --remote
npx supabase migration list --remote
```

- CLI 3 targets the **local** stack unless you pass `--remote`; without it, `db push` reports "Local database is up to date" and changes nothing on the hosted project.
- `--dry-run` must list exactly the migration files in `app/supabase/migrations/`, with no seeds and no roles.
- **Never** run `supabase db reset`, `supabase config push` or the seed script against the hosted project. `config.toml` is for the local stack (its URLs are `localhost` and its rate limits are raised for tests).
- Check: **Database → Migrations** in the dashboard lists them all; `https://<ref>.supabase.co` is now live.

**Recovery:** migrations are forward-only. A bad migration gets fixed by a new migration (tested locally with `npm run db:reset` first), never by editing a pushed one. Staging holds only test data, so the last resort is a new staging project and a fresh `db push`.

### 5. Vercel project

1. Sign up at `vercel.com` with **Continue with GitHub** using `cristiangramada` (Hobby plan). Give the Vercel GitHub app access to `cristiangramada/bronco-pickup` only.
2. **Add New → Project → Import** `bronco-pickup`.
   - Project name: e.g. `bronco-pickup-staging` (this sets the URL `https://bronco-pickup-staging.vercel.app`).
   - Framework: Next.js. **Root Directory: `app`**. Build and install commands: defaults.
   - Environment variables (Production):
     - `NEXT_PUBLIC_SUPABASE_URL` = `https://<ref>.supabase.co`
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the `sb_publishable_…` key
     - `NEXT_PUBLIC_SITE_URL` = the Vercel URL, `https://…vercel.app`, no trailing slash
   - Deploy.
3. **Settings → Build and Deployment → Node.js Version**: 24.x.
4. **Settings → Build and Deployment → Ignored Build Step**, Behavior: "Only build production", so pull requests don't build previews with no database configured.
5. Don't add Vercel's Supabase integration when the import screen offers it: it creates a separate Supabase project and copies server keys (including the secret key) into Vercel.
6. **Settings → Functions → Function Region**: Portland, USA (West), `pdx1`, next to the Supabase region `us-west-2`, then **Deployments → ⋯ → Redeploy**. Check: the `x-vercel-id` response header of `/api/health` ends its route with `::pdx1::`.
   - Why: the default `iad1` (Washington, D.C.) adds about 130 ms to every database call from the server. A page makes several in a row. The Stage 13 load test failed with `iad1` and its request timings passed with `pdx1` (`docs/acceptance-report.md`, NFR-02). Production (Stage 14b) needs the same: functions in the database's region.
7. `NEXT_PUBLIC_*` values are built into the pages: after changing any of them, **Deployments → ⋯ → Redeploy**.

### 6. Supabase Auth settings

All in the Supabase dashboard for `bronco-pickup-staging`. Set up custom SMTP **before** the templates: the dashboard locks template editing until custom SMTP is on. The hook is under **Authentication → Auth Hooks**; "Confirm email" is under **Sign In / Providers → User Signups**, not on the Email provider page.

| Where | Setting |
|---|---|
| Authentication → URL Configuration | Site URL = the Vercel URL, **no trailing slash** (the templates add `/auth/confirm`). Redirect URLs: add `https://<vercel-url>/**` |
| Authentication → Sign In / Providers → Email | Email provider on; **Confirm email on**; minimum password length **8**; leave other defaults |
| Authentication → Sign In / Providers (user signups) | Allow new users to sign up: on; anonymous sign-ins: off; manual linking: off |
| Authentication → Hooks → Add hook | "Before User Created", type Postgres, schema `app_private`, function `hook_before_user_created` |
| Authentication → Emails → Templates → Confirm signup | Subject `Confirm your Bronco Pickup account`; body: paste `app/supabase/templates/confirmation.html` |
| Authentication → Emails → Templates → Reset password | Subject `Reset your Bronco Pickup password`; body: paste `app/supabase/templates/recovery.html` |
| Authentication → Emails → SMTP Settings | Enable custom SMTP. Sender email `no-reply@<domain>`, sender name `Bronco Pickup`, host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key |
| Authentication → Rate Limits | Leave the defaults (email: 30/hour once custom SMTP is on) |

Even without the hook, a database trigger refuses non-`cpp.edu` addresses; the hook adds the readable error message.

### 7. Hosted smoke test

On the staging URL, in a private window:

1. `/api/health` and `/api/health/ready` return `"status":"ok"`.
2. Register with a non-`cpp.edu` address: refused with a readable message.
3. Register with a real `@cpp.edu` address: the confirmation email arrives (check inbox **and** spam), the link opens `/auth/confirm` on the staging URL, and confirming signs you in.
4. Sign out, use "Forgot password": the reset email arrives; the link lets you set a new password; sign in with it.
5. Repeat 3–4 with a second person's real `@cpp.edu` inbox (decision-log A10).
6. Student A creates a game; student B finds it on Discover, opens it and joins; both open the game room and exchange a message; both see it in My Games; B leaves; B's room link now says "Participants only".
7. A third signed-in student who never joined opens the room URL: "Participants only", no messages shown.

Record date, time, browser and result of each step in the stage handoff.

**Spam check:** if an email lands in Junk or quarantine, open its headers (Outlook: ⋯ → View → View message details) and read `Authentication-Results` and `X-Forefront-Antispam-Report`. SPF, DKIM and DMARC must all say `pass`; if they do and the verdict is `CAT:SPM`, the cause is the sender's reputation, not the setup. The first staging test (2026-11-28, a same-day domain) gave exactly that: all pass, `SCL:5`, quarantine and Junk.

## Load test (NFR-02)

Scripts in `app/scripts/load-test/` (Stage 13). Never with the secret key; never through email sign-up.

1. Put `BP_LOAD_PASSWORD` (a new random value) and `BP_LOAD_PUBLISHABLE_KEY` (the project's `sb_publishable_…` key) in `app/.env.local`.
2. With the local stack running, `node scripts/load-test/make-accounts-sql.mjs <file outside the repo>.sql 26`. Run that file in the hosted project's **SQL Editor**: it creates 26 confirmed `bp-loadtest-NN@cpp.edu` accounts with only a bcrypt hash (no email sent). Expect 26 / 26 / 26. Delete the file afterwards.
3. From `app/`: `BP_LOAD_BASE_URL=<site> BP_LOAD_SUPABASE_URL=https://<ref>.supabase.co BP_LOAD_OUT=<folder outside the repo> node scripts/load-test/run.mjs` (about 3 minutes; 10 "LOAD TEST" games appear on Discover meanwhile). It writes `summary.md` and `results.json` to the output folder.
4. Run `app/scripts/load-test/cleanup.sql` in the SQL Editor. Expect 0 / 0 / 0.

## Keeping staging alive

- Supabase pauses the project after 7 days with no activity and emails a warning first. Until Stage 13 is done, open the staging site (sign in, load Discover) at least every few days, or restore it from the dashboard if it pauses (free).
- No automated keep-alive or uptime monitor runs. Adding one (for example a scheduled ping) is a separate, owner-approved change.

## Deploying new code

- Vercel deploys `main` automatically when a commit on `main` is authored by `cristiangramada` (Hobby plan rule for private repositories). Merge commits made by other teammates are **blocked** from deploying.
- If a deploy is blocked: Cristian merges, or re-runs the latest deployment from the Vercel dashboard. Check the deployment status after every merge to `main`.
- New migrations: after the PR with the migration is merged, run `npx supabase db push --dry-run` then `npx supabase db push` from `app/` on an up-to-date `main`, **before** the new code is deployed or right after it. Record it in the inventory above.

## Rollback

- **App:** Vercel → Deployments → pick the last good deployment → **Instant Rollback** (or "Promote to Production"). Free on Hobby.
- **Database:** no automatic backups are assumed on the Free plan for this stage; roll forward with a fixing migration (see step 4 recovery).
