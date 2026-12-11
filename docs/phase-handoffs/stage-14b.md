# Stage 14b Handoff — Production deployment and final handoff

Date: 2026-12-10 · Owner: `cristiangramada` · Phase prompt: `implementation-prompts/13-deployment-and-handoff.md` (the parts Stage 14a didn't do: production, NFR-03, NFR-11, recovery) · Branch: `docs/stage-14b-production` (from `main` at `5b4257f`) · Status: **merged via PR #25** (2026-12-10)

## Completed work

- **Production at `https://broncopickup.me`.** By the owner's choice (decision-log A18), production is the Stage 14a environment under its own address, not a second copy:
  - Vercel project `bronco-pickup-staging`: domain `broncopickup.me` added, `www.broncopickup.me` redirects to it; `NEXT_PUBLIC_SITE_URL` = `https://broncopickup.me` (re-created as a Config variable; the old one was a write-only Secret), redeployed; Function Region stays `pdx1`.
  - Supabase project `bronco-pickup-staging` (`us-west-2`): Site URL `https://broncopickup.me`, redirect URL `https://broncopickup.me/**` added (the `vercel.app` one kept).
  - Namecheap DNS: the GitHub Pages `@` A records and `www` CNAME replaced with Vercel's records; the Resend records untouched.
  - Resend SMTP, the sign-up hook, the templates and the administrator didn't change.
- **NFR-03 tooling:** `app/scripts/uptime/check.mjs` checks `GET /api/health/ready` (site and database) at minute 0, every minute and at minute 30 of a session, logs each check with its time as it happens, writes a summary, and exits 0 only if all 31 passed. No keys, no packages, no paid service.
- **NFR-03 evidence:** a three-account workflow on production before the session, then a 30-minute check session (results below and in `docs/acceptance-report.md`).
- **NFR-11 evidence:** the billing and usage pages of Supabase, Vercel, Resend and Namecheap, reviewed on 2026-12-10.
- **Runbook** (`docs/deployment-runbook.md`) now covers production: the address steps with checks from outside, the demo-day procedure (test accounts, the full workflow, the uptime script), the cost review, keeping the project alive until grading, and backups and rollback as they really are on the free plans.

No application code, route, RPC, table, migration or contract changed.

### Files

- New: `app/scripts/uptime/check.mjs`, this handoff.
- Changed: `app/README.md` (one line on the uptime script), `docs/deployment-runbook.md`, `docs/decision-log.md` (A18), `docs/acceptance-report.md` (Stage 14b part; NFR-03 and NFR-11 rows), `docs/requirements-traceability.md`, `docs/progress-checklist.md`, `docs/roadmap.md`, `docs/implemented-vs-pending.md` (also its stale FR-12 row and title).
- Migrations: none. The hosted project still has all 14.

## Decisions and deviations

- **Decision-log A18 (2026-12-10): production reuses the staging environment.** Phase prompt 13 asks for separate production data; there is none. Earlier test games stay visible on the production site, and load tests run against the same database (`cleanup.sql` afterwards; never during a demo). Decided by Cristian, who is finishing the project alone; Jennifer and Garrison weren't available to confirm it.
- **`broncopickup.me` is the main address**; `www` redirects to it (Vercel's default 307).
- **Email stays on Resend** (`no-reply@broncopickup.me`); cpp.edu's spam filing is still open. Testers check Junk.
- **NFR-03 runs from the owner's PC** with the script, not a hosted monitor: no paid service, and recurring monitoring would need its own owner-approved schedule (phase prompt 13, step 4).
- **Test accounts for the workflow** are the SQL-created `bp-loadtest-01/02@cpp.edu` (no email sent), with a new `BP_LOAD_PASSWORD` in the owner's untracked `app/.env.local`.
- No contract change.

## Validation

2026-12-10, Pacific time (UTC where a script logged it). Windows 11 Home 25H2, Node v24.18.0; Cristian's MacBook (Safari) for the manual workflow.

| Check | Result |
|---|---|
| Script try-out: `BP_UPTIME_MINUTES=1 node scripts/uptime/check.mjs` against staging (02:11 UTC) | 2/2 OK, 289–875 ms, `pdx1`, exit 0 |
| Same against `https://does-not-exist.invalid` | 0/2, `ENOTFOUND`, exit 1 |
| `npx eslint --max-warnings=0 scripts/uptime/check.mjs` | clean |
| DNS (1.1.1.1, 8.8.8.8) | `broncopickup.me` → `216.198.79.1` (Vercel) |
| HTTPS | Let's Encrypt `CN=broncopickup.me`, valid until 2027-03-11 |
| `www` · `http://` | 307 → `https://broncopickup.me/` · 308 → `https://` |
| `/api/health/ready` on production | 200 `ready`, database `ok`, `x-vercel-id: sfo1::pdx1::…` |
| Pages signed out | `/games`, `/register` 200; `/my-games` → sign-in |
| Browser scripts of `/register` (9 files) | no secret key, no `service_role` |
| Register with `someone@example.com` (Cristian, Safari) | refused: "Use your @cpp.edu email address. Other domains, including subdomains, are not accepted." |
| Three-account workflow on production (Cristian; A = own account, B/C = test accounts), 18:38–18:45 | all steps passed: create tennis game, two join, room messages, My Games, report → dismiss, leave → "Participants only"; reset email arrived and worked |
| NFR-03 session | `node scripts/uptime/check.mjs` against `https://broncopickup.me`, 19:20:36–19:50:36 (03:20:36–03:50:36 UTC): **31/31 OK**, 185–558 ms, all `pdx1`, exit 0. The workflow above finished about 35 minutes earlier (the start waited for the campus DNS) |
| NFR-11 dashboards (Cristian's screenshots, about 19:00) | Supabase Free, spend cap on, invoices $0.00; Vercel Hobby; Resend $0/mo; domain auto-renew off. Usage: database 0.028 GB, egress 0.039 GB, 56 MAU; Vercel transfer 133.85 MB of 100 GB |
| Supabase → Database → Backups | "Free Plan does not include project backups" |

`npm run check`, `npm run test:db` and `npx playwright test` weren't re-run: this stage changed no application code (one standalone script, linted). CI runs them on the pull request.

**Not verified:**

- Namecheap billing history (not found in the dashboard) and the GitHub billing page: $0 as **stated by Cristian**, not viewed.
- Resend emails sent this month; Vercel function usage (not in the screenshot).
- Which folder the production reset email landed in.
- Vercel Instant Rollback (not exercised; the runbook describes it).
- NFR-03 covers one test session. There is no live demonstration to check: the professor replaced the live presentations with a recorded one (about 2026-12-03, because of a rain hazard), so the final project has no live demonstration.

## Open issues

- **Campus DNS caching:** for about an hour after the switch, Cal Poly's DNS still had "no address" cached, so the site didn't open on campus Wi-Fi for that hour. It works there now (the uptime session ran over it).
- **Email deliverability at cpp.edu** (from Stage 14a): still open.
- ~~Test accounts `bp-loadtest-01/02@cpp.edu` still on production.~~ Resolved 2026-12-10: Cristian ran `app/scripts/load-test/cleanup.sql` in the SQL editor after the session (0 / 0 / 0). The tennis test game (organized by Cristian) stays (no cancellation, A05).
- **No backups on the Supabase Free plan**; recovery is forward-only migrations.
- **Supabase pauses after 7 days idle:** use the site every few days until grading is done.
- **Domain renewal:** `broncopickup.me` expires 2027-11-29, auto-renew off.

## How to review

1. Open `https://broncopickup.me/api/health/ready`: `"status":"ready"`. Run `curl.exe -sI https://broncopickup.me/api/health` and look for `::pdx1::` in `x-vercel-id`.
2. From `app/`: `$env:BP_UPTIME_URL="https://broncopickup.me"; $env:BP_UPTIME_OUT="$HOME\bronco-uptime"; $env:BP_UPTIME_MINUTES=2; node scripts/uptime/check.mjs` (3 checks, exit 0).
3. Read `docs/deployment-runbook.md` → "Production address", "Before and during a demo" and "Cost and billing review", and the Stage 14b part of `docs/acceptance-report.md`.

## Next

- Polish: skipped (Cristian, 2026-12-10). The final re-run is CI on `main` after this PR (recorded in `docs/progress-checklist.md`).
- No live demo is planned (recorded presentation instead). If one is scheduled after all: the runbook's "Before and during a demo", recorded in `docs/acceptance-report.md`.
- The final package: add the hosted link `https://broncopickup.me`.
