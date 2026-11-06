# Stage 3 Handoff — Authentication

Date: 2026-11-05 · Phase prompt: `implementation-prompts/03-authentication-and-sessions.md` · Branch: `stage-03-auth` (from `main` at `ae93460`) · Status: **complete, approved by the owner (2026-11-05)**

Built on decision-log amendments A01–A10. Nothing is committed or pushed; all changes are in the working tree on `stage-03-auth`.

## Completed work

- **Real Supabase Auth flows (FR-01)**, replacing the Stage 1 "accounts are not available yet" placeholders:
  - **Register** (`/register`): display name, CPP email, password and confirmation. Exact `@cpp.edu` and A09 8–72 checks in the form, and again at the Auth boundary (Stage 2 hook + trigger). The page explains that this is a format and inbox check, not official university sign-in.
  - **Confirm** (`/auth/confirm`): landing page for the email link. Opening the link changes nothing; a "Confirm my email" button posts the one-time token hash, so mail scanners that pre-open links can't use it up. On success the student is signed in and sent to their intended page.
  - **Sign in** (`/sign-in`), with "send a new confirmation link" when the account isn't confirmed yet.
  - **Sign out** from the sidebar (desktop) and the top bar (mobile). It revokes this browser's refresh token and clears the cookies.
  - **Password reset** (`/forgot-password` → email → `/auth/confirm` → `/reset-password`).
  - **`/auth/callback`**: fallback for PKCE `?code=` links (Supabase's default templates).
- **Sessions** (`@supabase/ssr` cookies):
  - `src/proxy.ts` (Next 16's renamed middleware) refreshes the session cookies on page requests and redirects visitors on protected routes to `/sign-in?next=<path>`.
  - `src/server/session.ts` is the only place identity is decided. `getViewer()` validates the cookie with the Auth server on every request (revoked sessions are rejected) and reads the role from the RLS-protected profile row. It is per-request only, never cached across requests.
  - `src/data/supabase-server.ts`: cookie-based server client. It returns the same `DataClient` type as Stage 2's `createDataClient`.
- **Layers:**
  - `src/domain/auth-rules.ts`: email eligibility (mirrors `app_private.is_cpp_email`), password and display-name rules, `safeNextPath`, and the protected-route list.
  - `src/application/auth.ts`: the `AuthGateway` port, the `Viewer` type and the use cases (register, sign-in, resend, reset request, password change, `resolveViewer`).
  - `src/data/auth-gateway.ts`: the Supabase adapter, plus the provider-error → contract-code mapping.
  - `src/features/auth/`: Server Actions and form components.
- **Protected routes:** `/games/new`, `/games/[id]/edit`, `/games/[id]/room`, `/my-games` and `/profile` require a signed-in student. `/admin/reports` also requires the administrator role; students see an "Administrators only" page. Each still shows its honest "not available yet" placeholder once signed in. Public discovery (`/games`, `/games/[id]`) stays open (A03).
- **D07 bootstrap:** if the profile row is missing, the server calls `ensure_profile()` once. If that also fails, protected pages show a "Finish setting up your account" panel with Try again and Sign out, and nothing pretends the profile exists.
- **Session-aware shell:** the sidebar shows the student's display name, an initial avatar, "Administrator" when applicable, and Sign out. It shows no email. Visitors see "Sign in or register", which returns them to the current page.
  - The account parts stream in behind `<Suspense>` with a neutral placeholder, so no identity appears before the server has checked.
- **Cross-tab safety:** `AuthSync` records an opaque account key per tab. Signing out or switching accounts in one tab makes the other tabs clear `bp:` session storage and re-render from the server.
- **Accessible states:** a pending label on every submit button; inline field errors linked to their inputs; an error summary announced as an alert and focused; success and status notices. Entered values (never passwords) are kept on failure.
- **Email templates:** `app/supabase/templates/confirmation.html` and `recovery.html`, wired up in `config.toml`. Redirect URLs now allow `<origin>/**`.

### Files

New:
- `src/domain/auth-rules.ts` (+ test)
- `src/application/auth.ts` (+ test)
- `src/data/auth-gateway.ts` (+ test), `supabase-server.ts`, `supabase-proxy.ts`
- `src/server/session.ts`, `src/proxy.ts`
- `src/features/auth/*` (actions, 6 form components, helpers)
- `src/components/layout/account-area.tsx`, `auth-sync.tsx`, `require-auth.tsx`, `sign-in-link.tsx`
- `src/app/(auth)/auth/confirm/page.tsx`, `src/app/auth/callback/route.ts`
- `supabase/templates/*`
- `tests/db/auth-flow.test.ts`, `e2e/auth.spec.ts`, `e2e/support/*`

Changed:
- The four account pages and the six protected pages.
- `app-shell.tsx`, `auth-shell.tsx`.
- `supabase/config.toml`, `playwright.config.ts`, `vitest.db.config.mts`, `tests/db/global-setup.ts` (Mailpit URL and cleanup).
- `e2e/shell.spec.ts`.
- `app/README.md`, `app/supabase/README.md`.
- Dated amendments to `docs/data-and-api-contracts.md` and `docs/requirements-traceability.md`.

Removed: `src/components/layout/auth-unavailable.tsx`.

No migration was added; generated types are unchanged.

## Decisions and deviations

- **Server Actions instead of JSON route handlers for account forms.** Next.js only accepts them as same-origin POSTs, which provides the CSRF protection the contract asks for. They return the contract's error codes. Recorded in the contracts amendment.
- **Token-hash email links with a confirm button** instead of Supabase's default `?code=` links. The default PKCE links only work in the browser that registered, and Outlook-style link scanners would use up a GET link. **Hosted projects must paste the two templates into the dashboard** (documented in `app/supabase/README.md`).
- **Recovery marker cookie.** Local Supabase records both confirmation and reset links as the `otp` sign-in method (verified), so the session can't show that a reset link was used. `/reset-password` therefore requires a 15-minute httpOnly cookie bound to the user and set only by a verified recovery link. Without it, even a signed-in student can't change the password there.
- **No account discovery.** A duplicate registration gives the same "check your inbox" answer and creates nothing; this version of Supabase returns `user_already_exists`, which the adapter hides. Reset requests answer the same for unknown addresses, and ineligible sign-in emails get "Email or password is incorrect." The one exception is that an unconfirmed account is told to confirm, because the provider reports it and the student needs the resend option.
- **`getUser()` on every request**, not only JWT verification, so a revoked session (sign-out elsewhere, deleted session) is rejected at once. The proxy uses `getClaims()` (local ES256 verification) only for the early redirect. This costs one Auth round-trip per page render.
- **`connection()` before the session read.** Cache Components refuses `Date.now()` (used by supabase-js expiry checks) during prerendering. The account UI therefore always renders at request time and is never part of the static shell or a prefetch.
- **Unconfirmed or non-`cpp.edu` sessions are visitors (A03).** They can't normally exist because sign-in is blocked, but the viewer check repeats it.
- **No browser Supabase client was added.** Nothing in Stage 3 needs one, and keeping auth entirely server-side is simpler. The handoff's "browser client" item is deferred until a feature needs it, for example avatar upload in Stage 4.
- **Registration collects the display name** (the UI reference has it). The profile bootstrap reads only `display_name` from metadata, never the role.
- The phase prompt names the handoff `phase-03.md`; per your instructions it is `stage-03.md`.

## Validation (actually executed, 2026-11-05, Windows 11, Node 24.18.0, Docker 29.9.2, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **159/159 unit tests** (14 files), build of 21 routes plus proxy |
| `npm run db:reset` then `npm run test:db` | exit 0: **135/135** (8 DB files + the 2 adapter-mapping files) |
| `npx playwright test` (production build on :3100 against local Auth + Mailpit) | **74/74 passed**: 26 new auth tests, 48 shell/axe/responsive |
| `npm run test:db:coverage` | `auth-gateway.ts` 85% statements / 81% branches; `game-repository.ts` 96%, `game-dto.ts` 95% |
| `npx vitest run --coverage` | `application/auth.ts` 100%, `domain/auth-rules.ts` 97% statements |
| `grep` of `.next/static` for the secret key's name, its value and `sb_secret_` | 0 / 0 / 0 |
| Teardown check: `auth.users` with `bp-e2e-%` / `bp-test-%` after the runs | 0 / 0 |
| `supabase gen types` diffed against the committed file | identical |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–2 |

What the new tests cover (all against the real local Auth server; nothing is mocked except the unit tests' fake gateway):

- **Registration:**
  - Register → confirmation email in Mailpit → open the link (no session yet) → button → signed in on the intended game URL.
  - Survives reload; protected pages open; the used link fails a second time.
  - Unconfirmed sign-in is refused and offers a resend; the resend sends a new email.
- **Domains:** gmail, a subdomain, a suffix (`cpp.edu.evil.com`) and a look-alike are rejected inline, with zero users stored. The adapter called directly (form check bypassed) is still refused by the Auth hook.
- **Passwords:** 7 and 73 characters are rejected (form and provider); mismatch is explained.
- **Duplicates and roles:** a duplicate registration answers the same, keeps one account and doesn't change its password. A metadata `role: administrator` is ignored.
- **Sign-in:** a wrong password gets a generic message, keeps the email, clears the password and focuses the error. Unknown accounts get the same message.
- **Return paths:** visitors on all 6 protected routes are redirected with `next` and land back after sign-in. `https://evil…`, `//evil`, `/\evil` and `/sign-in` fall back to `/games`.
- **Sign-out:** the cookie is gone; Back and protected pages redirect; no name remains. The old refresh token can't refresh, and the old access token is rejected by Auth.
- **Account changes:** switching accounts never shows the previous student. Signing out in one tab moves the other tab off a protected page.
- **Bypass attempts:**
  - A tampered cookie (another user's id) is treated as signed out and shows nothing of the victim.
  - Deleting the session server-side signs the browser out on the next request.
  - Clearing cookies and reloading loses the private page.
  - A forged JWT is rejected by `getUser` and `getClaims`.
- **Roles:** a student gets "Administrators only" on `/admin/reports`; an administrator (provisioned through the owner-only function) sees the page and the role label.
- **D07:** a deleted profile row is recreated on the next request, and the use-case tests cover the failure panel path.
- **Reset:** request → email → button → new password → the old password fails, the new one works. `/reset-password` is locked without a fresh link, even when signed in. Unknown addresses get the same answer and receive no email; an ineligible address creates nothing.
- **Accessibility:** axe finds no critical/serious issues on all account pages (including the incomplete-link and error states). Sign-in works by keyboard alone. The 375/768/1024/1440 overflow checks still pass for `/sign-in` and `/register`.

**Not verified:**
- A hosted Supabase project: dashboard templates, redirect URLs and the hook.
- Real email delivery through Resend (A10). Local email is Mailpit only.
- Natural access-token expiry after the full hour. Expiry handling was tested through revocation and forged tokens, not by waiting 3600 s.
- Real link scanners.
- Manual screen-reader passes.
- Browsers other than Chromium.
- The CI workflow (no CI run).
- Coverage of Server Actions, guards and form components: Playwright exercises them but doesn't report coverage.

## Open issues

- **Hosted setup is manual:** Site URL, redirect URLs `<origin>/**`, the two email templates, the hook and SMTP. See `app/supabase/README.md`.
- **Server Actions are reachable by direct POST** like any endpoint. Each one re-checks the session itself (reset requires the recovery marker; retry requires sign-in), and all data writes are re-authorized by the database. Feature actions in later stages must follow the same rule.
- The account UI costs one Auth round-trip per page render (`getUser`). That's acceptable at this scale; revisit with `getClaims` plus a short-lived check if NFR-02 load tests show it matters.
- After this run the local database is reset with no demo data. Run `npm run db:seed` for demo accounts (sign in with `LOCAL_SEED_PASSWORD`).
- npm audit dev-tooling advisories, carried over.
- **CI (added after approval):** the browser tests need the local stack, so they moved from the `app` job into a new `integration` job (formerly `database`) that starts Supabase, runs `npm run test:db`, writes `.env.local` with the new `npm run env:local` script and then runs Playwright. The first CI result is on PR #2.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running; restart the stack once so the new email templates load
npm run db:reset
npm run check
npm run test:db             # 135 tests incl. auth-flow against real local Auth + Mailpit
npx playwright test         # 74 tests incl. e2e/auth.spec.ts
npm run dev                 # register at http://localhost:3000/register, read the email at http://127.0.0.1:54324
```

## Next stage — Stage 4: Profiles & avatars (phase 05)

Prerequisites are met: real sessions, `getViewer()`/`requireSignedIn()` for server pages and actions, profile bootstrap with retry, the `profiles` RLS and column allowlist, and the private `avatars` bucket.

Work:
- Profile view and edit at `/profile`: display name, bio, preferred sports, a per-sport skill map, and an optional avatar (D06).
- Image content validation and re-encode or metadata strip before publication.
- Use the cookie server client for all writes. Add a browser client only if direct Storage upload is chosen.
- Tests:
  - Cross-user edit denial through the UI and actions.
  - Role and `id` can't be changed.
  - Avatar type, size and owner-folder rules.
  - Persistence across reloads.
