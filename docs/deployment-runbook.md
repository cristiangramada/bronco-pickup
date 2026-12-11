# Bronco Pickup — deployment runbook (Stages 14a and 14b)

How the hosted environment is built, checked before demos and kept running. Holder of every account: Cristian (`cristiangramada`).

- **Stage 14a (2026-11-28)** built it as **staging** at `https://bronco-pickup-staging.vercel.app`.
- **Stage 14b (2026-12-10)** made the same environment **production** at `https://broncopickup.me` (decision-log A18): same Supabase project, same Vercel project, one database. The `vercel.app` address keeps working. The project names still say "staging".

Sections: [plans](#plans) · [inventory](#environment-inventory-no-secrets) · [setup order](#order) · [production address](#production-address-stage-14b) · [before and during a demo (NFR-03)](#before-and-during-a-demo-nfr-03) · [cost review (NFR-11)](#cost-and-billing-review-nfr-11) · [load test](#load-test-nfr-02) · [keeping it alive](#keeping-the-project-alive) · [deploying](#deploying-new-code) · [rollback](#rollback)

**No secret values go in this file, the repo, chat or handoffs.** Passwords, API keys and the database password live only in the service dashboards and the owner's password manager.

## Plans

Plan terms were checked on 2026-11-28 (re-check before relying on them; the dated cost review is in `docs/acceptance-report.md` → NFR-11):

| Service | Plan | Limits that matter here |
|---|---|---|
| Supabase | Free | 2 active projects per organization; a project **pauses after 7 days without activity** (restore it from the dashboard; it is free); 500 MB database, 1 GB file storage |
| Vercel | Hobby (non-commercial) | Private repo: only commits by the Vercel account owner deploy automatically (see "Deploying new code") |
| Resend | Free | 100 emails/day, 3,000/month, up to 3 domains |
| Domain | GitHub Student Developer Pack | Free for the first year; renews at the registrar's normal price (decide before renewal) |

## Environment inventory (no secrets)

| Item | Value |
|---|---|
| Production URL | `https://broncopickup.me` (since 2026-12-10, Stage 14b); `https://www.broncopickup.me` redirects to it |
| Also serves the same app | `https://bronco-pickup-staging.vercel.app` (Stage 14a address; same deployment and database) |
| Vercel project | `bronco-pickup-staging` (Hobby, account `cristiangramada`); Root Directory `app`; Node.js 24.x; production branch `main`; Ignored Build Step "Only build production"; Function Region **Portland, USA (West) `pdx1`** (since 2026-12-05, Stage 13) |
| Supabase project | `bronco-pickup-staging` (Free, owner's organization); project ref `heiawjooyxhukzqwxccw`; region `us-west-2`; Postgres 17. Data API on, automatic grants and automatic RLS for new tables off |
| Resend | Free plan, owner's account; API key `supabase-staging` (sending access, `broncopickup.me` only), stored only in Supabase SMTP settings |
| Email sender | `no-reply@<domain>`, name "Bronco Pickup", via Resend SMTP |
| Domain | `broncopickup.me` (Namecheap, Student Pack, registered 2026-11-28; verified in Resend `us-east-1` the same day). Sends the auth email and, since Stage 14b, is the website address: `@` A record and `www` CNAME point at Vercel (values from Vercel → Domains). The Resend records (`send`, `resend._domainkey`, `_dmarc`) are unchanged |
| Vercel domains | `broncopickup.me` (production); `www.broncopickup.me` → redirects to `broncopickup.me`; `bronco-pickup-staging.vercel.app` |
| Vercel environment variables (Production only) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` = `https://broncopickup.me` (was the `vercel.app` URL until Stage 14b) |
| Supabase Auth URLs | Site URL `https://broncopickup.me`; Redirect URLs `https://broncopickup.me/**` and `https://bronco-pickup-staging.vercel.app/**` |
| Not on Vercel, on purpose | `SUPABASE_SECRET_KEY` (only test/setup scripts use it), `LOCAL_SEED_PASSWORD` (local only), the Resend API key (only in Supabase SMTP settings) |
| Migrations applied | all 14 files in `app/supabase/migrations/`, up to `20261128120000_reporting_moderation.sql` (pushed 2026-11-28 after PR #21). Update when new ones are pushed |
| Administrators | one administrator (the owner's `@cpp.edu` account), set 2026-11-28 with `app_private.set_administrator` in the SQL editor |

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

## Production address (Stage 14b)

Production reuses this environment (decision-log A18), so it needs only the address. Done on 2026-12-10. Don't touch the Resend records at Namecheap (`send`, `resend._domainkey`, `_dmarc`, anything on the `send` subdomain).

1. **Vercel → project `bronco-pickup-staging` → Settings → Domains → Add Domain**: `broncopickup.me`, option "Add broncopickup.me and redirect www.broncopickup.me to it", environment Production. Vercel then lists the records it wants: an **A** record for `@` and a **CNAME** for `www`. Use exactly those values.
2. **Namecheap → Domain List → `broncopickup.me` → Manage → Advanced DNS → Host Records**:
   - delete the four **A** records for `@` that point at GitHub Pages (`185.199.108.153`, `.109.153`, `.110.153`, `.111.153`), the **CNAME** for `www` and any **URL Redirect Record** for `@` or `www`;
   - add **A**, host `@`, Vercel's value, TTL Automatic; add **CNAME**, host `www`, Vercel's value, TTL Automatic.
3. Wait until Vercel → Domains shows **Valid Configuration** for both names (the HTTPS certificate is issued automatically).
4. **Vercel → Settings → Environment Variables**: `NEXT_PUBLIC_SITE_URL` = `https://broncopickup.me` (no trailing slash). Then **Deployments → newest production deployment → ⋯ → Redeploy** (the value is built into the pages).
5. **Vercel → Settings → Functions → Function Region**: stays Portland `pdx1` (next to the database in `us-west-2`; see step 5.6 above).
6. **Supabase → Authentication → URL Configuration**: Site URL `https://broncopickup.me` (the email links use it); **Redirect URLs → Add URL** `https://broncopickup.me/**`. Keep the `vercel.app` entry.
7. Resend, SMTP, the hook, templates and administrators don't change.

**Check from outside** (any terminal; no keys needed):

```powershell
nslookup broncopickup.me 1.1.1.1
curl.exe -sI https://www.broncopickup.me/
curl.exe -s -D - https://broncopickup.me/api/health/ready
```

- DNS returns Vercel's address, not `185.199.*`.
- `www` answers with a redirect (Vercel's default `307`) to `https://broncopickup.me/`; `http://` answers `308` to `https://`.
- If your own computer still gets `185.199.*` or no answer, its DNS cache is older: add `--doh-url https://1.1.1.1/dns-query` to `curl.exe`, or wait.
- `/api/health/ready` returns 200 and `"status":"ready"`, and its `x-vercel-id` header has `::pdx1::` (the part before it is the edge location near you, e.g. `sfo1`).
- Then the hosted smoke test above (step 7) on `https://broncopickup.me`: the confirmation and reset links must open `https://broncopickup.me/auth/confirm`.

## Before and during a demo (NFR-03)

NFR-03: during each scheduled 30-minute demonstration or test session, a check once a minute must succeed 100% of the time, and the complete primary workflow must pass right before the demo.

**A day or two before:** open the site and sign in (this also keeps the Supabase project from pausing). If the project is paused, restore it from the Supabase dashboard (free).

**Test accounts for the workflow** (the demo needs three students; you are one): with the local stack running, from `app/`, `node scripts/load-test/make-accounts-sql.mjs <file outside the repo>.sql 2`, run that file in the **SQL Editor**, delete the file. This gives `bp-loadtest-01@cpp.edu` and `bp-loadtest-02@cpp.edu` with the `BP_LOAD_PASSWORD` from `app/.env.local`; no email is sent. Remove them afterwards with `cleanup.sql` (it also removes games they organized).

**Immediately before the demo, the full workflow** on `https://broncopickup.me`, three browser windows (one normal, two private, or three devices):

1. You (A) sign in and create a **tennis** game for later today or tomorrow.
2. B and C sign in, find it on Discover (search or the Sport filter), open it and **join**. Details show 3 players.
3. Everyone opens the **game room**; A sends a message, B and C see it without reloading; B replies and A sees it.
4. Each opens **My Games**: the game is listed for A (also under Hosting), B and C.
5. Extra scenario (FR-12): B reports A's message; A, as administrator, opens **Admin → Reports** and dismisses or removes it.
6. C leaves the game; C's room link says "Participants only".

Write down the time and result of each step. If any step fails, the demo isn't ready.

**During the session** (from `app/` on a computer that stays awake and online the whole time; nothing to install):

```powershell
$env:BP_UPTIME_URL = "https://broncopickup.me"; $env:BP_UPTIME_OUT = "$HOME\bronco-uptime"; $env:BP_UPTIME_LABEL = "demo 1"
node scripts/uptime/check.mjs
```

- Start it at the session start. It checks `/api/health/ready` (site **and** database) at minute 0, every minute, and at minute 30: 31 checks. A check passes only with HTTP 200 and `"status":"ready"` within 10 seconds.
- It prints each check, writes `uptime-<start>.jsonl` as it goes and `summary-<start>.md` at the end, and exits 0 only if all 31 passed. Ctrl+C stops it early, which counts as a fail.
- Copy the summary's figures (start, end, checks passed, slowest answer, region) into `docs/acceptance-report.md` → NFR-03 with the date. A script and this runbook don't mean monitoring has run: only a logged session counts.
- Don't run a load test during a demo (same database, decision-log A18).

## Cost and billing review (NFR-11)

NFR-11: at the end of every sprint, all hosted services' billing shows $0, no paid AI service is needed at runtime, and usage stays within the Supabase and Vercel free-plan limits. Look at each page and write the date and what it shows into `docs/acceptance-report.md` → NFR-11. Don't copy card numbers or invoices into the repo.

| Service | Where | What to record |
|---|---|---|
| Supabase | Organization → **Billing**: plan, upcoming invoice, payment method. Organization → **Usage**: database size, egress, storage size, monthly active users, against the limits shown. Project → **Database → Backups** | Plan Free; amount due $0; each usage figure vs. its limit; what the Backups page offers on Free |
| Vercel | Account (Hobby) → **Settings → Billing**; **Usage** tab: Fast Data Transfer, Edge Requests, Function invocations and duration, against the Hobby limits | Plan Hobby; $0; each usage figure vs. its limit |
| Resend | **Settings → Billing** (or **Usage**): plan and emails sent this month and today | Plan Free; $0; emails vs. 100/day and 3,000/month |
| Namecheap | **Profile → Billing → Billing History**, and Domain List → `broncopickup.me` (expiry date, auto-renew) | $0 for the domain (Student Pack); expiry date; auto-renew state (turn it off unless the team wants to pay to keep the domain) |
| GitHub | Settings → **Billing and licensing**: Actions minutes for the private repository | $0; minutes used vs. the included minutes |

The app needs no paid AI service at runtime: `app/package.json` has no AI SDK, and no AI key is set on Vercel.

## Load test (NFR-02)

Scripts in `app/scripts/load-test/` (Stage 13). Never with the secret key; never through email sign-up.

1. Put `BP_LOAD_PASSWORD` (a new random value) and `BP_LOAD_PUBLISHABLE_KEY` (the project's `sb_publishable_…` key) in `app/.env.local`.
2. With the local stack running, `node scripts/load-test/make-accounts-sql.mjs <file outside the repo>.sql 26`. Run that file in the hosted project's **SQL Editor**: it creates 26 confirmed `bp-loadtest-NN@cpp.edu` accounts with only a bcrypt hash (no email sent). Expect 26 / 26 / 26. Delete the file afterwards.
3. From `app/`: `BP_LOAD_BASE_URL=<site> BP_LOAD_SUPABASE_URL=https://<ref>.supabase.co BP_LOAD_OUT=<folder outside the repo> node scripts/load-test/run.mjs` (about 3 minutes; 10 "LOAD TEST" games appear on Discover meanwhile). It writes `summary.md` and `results.json` to the output folder.
4. Run `app/scripts/load-test/cleanup.sql` in the SQL Editor. Expect 0 / 0 / 0.

## Keeping the project alive

- Supabase pauses the project after 7 days with no activity and emails a warning first. Until the final demo and grading are done, open `https://broncopickup.me` (sign in, load Discover) at least every few days, or restore it from the dashboard if it pauses (free).
- No automated keep-alive or uptime monitor runs. `app/scripts/uptime/check.mjs` runs only when started by hand for a demo session. Adding a scheduled ping is a separate, owner-approved change.

## Deploying new code

- Vercel deploys `main` automatically when a commit on `main` is authored by `cristiangramada` (Hobby plan rule for private repositories). Merge commits made by other teammates are **blocked** from deploying.
- If a deploy is blocked: Cristian merges, or re-runs the latest deployment from the Vercel dashboard. Check the deployment status after every merge to `main`.
- New migrations: after the PR with the migration is merged, run `npx supabase db push --dry-run` then `npx supabase db push` from `app/` on an up-to-date `main`, **before** the new code is deployed or right after it. Record it in the inventory above.

## Rollback

- **App:** Vercel → Deployments → pick the last good deployment → **Instant Rollback** (or "Promote to Production"). Free on Hobby.
- **Database:** the Free plan has **no backups** (Supabase → Database → Backups says "Free Plan does not include project backups", checked 2026-12-10). Roll forward with a fixing migration (see step 4 recovery). Before risky manual changes, export what you need from the SQL editor first.
- Instant Rollback wasn't exercised in Stage 14b. On Hobby it goes back to the previous production deployment only; after a rollback, new deployments don't take the domains until you **Undo Rollback** (or promote one).
