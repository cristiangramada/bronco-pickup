# Bronco Pickup — Technical Design Specification (as built)

CS 4800.02 Software Engineering · Fall 2026 · Final-project package, 2026-12-10

This document describes the system as it was built and deployed, from the code in `app/`, the 14 database migrations and the deployment runbook. The team's original design is the Software Architecture Specification of 5 October 2026 (in-class Exercise 5, `bronco-pickup-software-architecture-specification.docx` and `bronco-pickup-software-architecture.svg`); section 9 lists where the build differs from it.

Contents: 1 context and deployment · 2 architecture layers · 3 components · 4 data model · 5 class and type relationships · 6 sequence diagrams · 7 security design · 8 quality tactics · 9 differences from the original architecture · 10 technology versions

## 1. Context and deployment

![Deployment and context diagram](diagrams/deployment.svg)

| Node | What runs there | Notes |
|---|---|---|
| Student's browser | Server-rendered pages plus small React client parts (forms, join/leave, game room, dialogs) | Talks only to Vercel, over HTTPS. Chrome, Edge and Safari were tested (NFR-09, decision-log A15) |
| Vercel, Hobby plan | Edge network (HTTPS certificate, `www` redirect, static assets) and serverless functions in `pdx1` (Portland) running the Next.js app on Node.js 24 | Project `bronco-pickup-staging`, Root Directory `app`; only three browser-safe `NEXT_PUBLIC_*` variables. The region sits next to the database (moved from `iad1` after the first load test) |
| Supabase, Free plan, `us-west-2` | PostgreSQL 17 behind the Data API, Auth, Storage | Project `bronco-pickup-staging`; serves as production too (decision-log A18) |
| Resend, Free plan | SMTP for Supabase Auth's confirmation and reset emails | Sender `no-reply@broncopickup.me`; SPF, DKIM and DMARC records at Namecheap |
| Namecheap DNS | `broncopickup.me` → Vercel (A and `www` CNAME) | Domain from the GitHub Student Developer Pack |
| GitHub | Private repository, pull requests, CI (`app` and `integration` jobs) | Vercel builds and deploys `main` |
| Developer PC | Supabase CLI (`supabase db push --remote`) and the test scripts | Migrations reach the hosted database only this way |

**Actors:** visitor (signed out), student (confirmed `@cpp.edu` account), organizer (a student who created a game), administrator (a student whose profile has the administrator role, set only in the SQL editor).

## 2. Architecture layers

![Architecture layers](diagrams/architecture-layers.svg)

The app is one Next.js project with the App Router (`app/src`). Each folder is a layer with one job:

| Layer | Folder | Responsibility |
|---|---|---|
| Presentation | `src/app`, `src/components`, `src/features` | Routes, layouts, pages (Server Components), client components, Server Actions, route handlers (`/api/health`, `/api/health/ready`, `/api/avatars/...`) |
| Server composition | `src/server`, `src/proxy.ts`, `src/config` | Who is asking (`getViewer`, `requireSignedIn`), validated with Supabase Auth on every request; session-cookie refresh; environment validation |
| Application | `src/application` | Use cases, DTOs, repository ports (interfaces), `AppError` and the error codes. No React or database imports |
| Domain | `src/domain` | Pure rules: vocabulary, game fields, campus time, discovery and My Games URLs, email rule, avatar rules, game status. No framework imports |
| Data | `src/data` | Supabase clients, repositories that call the RPCs, zod parsing of rows, error mapping, generated database types |
| Database | `app/supabase/migrations` | Tables, row-level security, RPCs, triggers and checks. The final authority on every write |

Forms post to **Server Actions** (same-origin POSTs; Next.js checks the Origin header, which protects the cookie session against CSRF). Pages read data on the server. The design started with JSON endpoints (`/api/games`, …); the build replaced them with Server Actions and server-side reads (`docs/data-and-api-contracts.md`, Stage 3–8 amendments).

## 3. Components

![Component diagram](diagrams/components.svg)

| Component | Requirement | UI and routes | Use case and adapter | Database functions |
|---|---|---|---|---|
| Accounts | FR-01 | `/register`, `/sign-in`, `/forgot-password`, `/reset-password`, `/auth/confirm`, `/auth/callback` | `application/auth.ts`, `data/auth-gateway.ts` | Supabase Auth, `hook_before_user_created`, `ensure_profile` |
| Profiles and avatars | FR-02 | `/profile`, `/api/avatars/<user>/<file>.webp` | `application/profile.ts`, `data/profile-repository.ts`, `data/avatar-image.ts` | `profiles` (RLS), Storage bucket `avatars` |
| Game management | FR-05, FR-06, FR-07 | `/games/new`, `/games/[id]/edit`, `/games/[id]` | `application/games.ts`, `data/game-repository.ts` | `create_game`, `update_game`, `get_game` |
| Discovery | FR-03, FR-04 | `/games?q=&sport=&date=&location=&skill=&availability=` | `application/discovery.ts`, `data/discovery-repository.ts` | `list_games` |
| Participation | FR-08, FR-09 | Join/Leave on `/games/[id]` | `application/participation.ts`, `data/game-repository.ts` | `join_game`, `leave_game` |
| My Games | FR-11 | `/my-games`, `/my-games?view=hosting` | `application/my-games.ts`, `data/my-games-repository.ts` | `list_my_games` |
| Game room | FR-10 | `/games/[id]/room` | `application/messages.ts`, `data/message-repository.ts` | `list_game_messages`, `send_message` |
| Moderation | FR-12 | Report on details and messages; `/admin/reports` | `application/moderation.ts`, `data/moderation-repository.ts` | `submit_report`, `list_reports`, `resolve_report` |
| Health | NFR-03 | `/api/health`, `/api/health/ready` | `data/health.ts` | `health_check` |

## 4. Data model

The entities, attributes and relationships are in the domain model and ER diagram ([`domain-model.md`](domain-model.md), part of the Requirements Specification). In short: `profiles` (one per Supabase Auth user), `games`, `participations` (who is in which game), `messages`, `reports`, and the reference tables `sports`, `locations` and `location_sports`.

## 5. Class and type relationships

Bronco Pickup is written in TypeScript as **modules of functions and types, not class hierarchies.** The only class is `AppError` (extends `Error`). The two diagrams below show what plays that role in this code: how the data types build on each other, and how use cases depend on interfaces that the data layer implements.

![Type hierarchy](diagrams/type-hierarchy.svg)

- **Game shapes** grow by intersection: `GameSummary` → `DiscoveryCard` (adds open/full and spots left) → `MyGameCard` (adds whether the viewer organizes it). `GameDetail` contains the organizer and participants as `PersonRef`s.
- **`Viewer`** is a union: visitor, student (with their profile summary) or a signed-in account whose profile is missing. `SignedInViewer` is the same without the visitor case.
- **`ParticipationOutcome`** is a union of committed outcomes (`joined`, `left`, and the unchanged `already_joined`, `not_member`) and refusals (`full`, `started`, `unavailable`, `forbidden`, `signed_out`, `uncertain`).

![Ports and adapters](diagrams/ports-and-adapters.svg)

- **Ports** are TypeScript interfaces in `src/application` (`GameRepository`, `ParticipationRepository`, `MessageRepository`, …).
- **Adapters** are factory functions in `src/data` (`createGameRepository(db)`, …) that return objects implementing the port, using a Supabase client made from the caller's own cookie session.
- Unit tests pass fake objects for the ports; the database tests exercise the real adapters against a local Supabase stack.

## 6. Sequence diagrams

### 6.1 Two students join the last spot (FR-08, FR-09, NFR-07)

![Join the last spot](diagrams/sequence-join-last-spot.svg)

Capacity is decided only inside `join_game`, under the game's row lock (`SELECT … FOR UPDATE`), with the database clock. The browser sends only the game id: no user id, count or status.

### 6.2 Send a game-room message (FR-10)

![Send a message](diagrams/sequence-send-message.svg)

The room polls every 4 seconds (no Realtime subscription). Each message carries a browser-made request id, so a retry after a lost response can't post twice.

### 6.3 Report a message and remove it (FR-12)

![Report and moderate](diagrams/sequence-report-and-moderate.svg)

### 6.4 Register and confirm an account (FR-01)

![Register and confirm](diagrams/sequence-register-and-confirm.svg)

## 7. Security design

| Rule | How it is enforced |
|---|---|
| Only `@cpp.edu` addresses, confirmed | Domain rule in the form; `hook_before_user_created` and a trigger on `auth.users` in the database; unconfirmed or other sessions count as visitors |
| Identity comes from the session, never the request | Server Actions take no user id; RPCs use `auth.uid()`; `getViewer()` validates the session with Supabase Auth on every request |
| Every table is protected | Row-level security on all 8 tables; default grants revoked; `messages` and `reports` closed to direct API access (RPCs only) |
| Writes go through checked functions | `security definer` RPCs with an empty `search_path`, granted only to `authenticated` (visitors, `anon`, may call only `list_games`, `get_game` and `health_check`, and read the reference tables) |
| Capacity and start time can't be raced | `join_game`, `leave_game`, `update_game`, `send_message` lock the game row and check the clock after the lock |
| Visitors see counts, not names | `get_game` and `list_games` return organizer and roster only to confirmed students (decision-log A03) |
| Administrators only moderate | `list_reports` and `resolve_report` check the role from the `profiles` row; the role is set only by an owner-only SQL function |
| No secrets in the browser | Vercel holds only the URL, the publishable key and the site URL; the secret key is used only by local test and set-up scripts |
| Private pages aren't cached across accounts | Personalized responses are `private`/`no-store`; an account change ends in a full page load |
| Uploaded photos are safe | Re-encoded on the server to a 512×512 WebP without metadata; served only to signed-in students |

## 8. Quality tactics

| Quality requirement | Tactic | Measured result |
|---|---|---|
| NFR-02 performance | Indexed keyset paging in the database, functions next to the database (`pdx1`) | 25 simulated users: every request group ≥ 95% within 2 s; page loads 29/30 within 3 s (A17) |
| NFR-03 availability | Managed hosting; `/api/health/ready` checks the database; `app/scripts/uptime/check.mjs` | 31/31 once-a-minute checks over 30 minutes on production |
| NFR-05 accessibility | Semantic HTML, labelled controls, visible focus, contrast checks, axe in the browser tests | 0 serious or critical axe findings; keyboard-only workflow passes |
| NFR-06 security | Section 7 | Database authorization tests for every operation |
| NFR-07 integrity | Row locks, idempotent retries, counts from committed rows | Exactly 1 of 20 simultaneous last-spot joins succeeds; 58/58 cross-view checks agree |
| NFR-10 maintainability | Layers, ports, typed modules, lint, typecheck, CI | Every critical module ≥ 80% statement coverage |
| NFR-11 cost | Free plans, no paid API | $0 on every service |

Details: Test Plan and Results ([`test-plan-and-results.md`](test-plan-and-results.md)) and [`acceptance-report.md`](acceptance-report.md).

## 9. Differences from the original architecture (Exercise 5)

| Original design (5 October 2026) | As built | Why |
|---|---|---|
| JSON route handlers for every operation (`/api/games`, `/api/games/[id]/join`, …) | Server Actions and server-side reads; only health and avatar route handlers | Same-origin POSTs protect the cookie session; nothing else consumes a JSON API (contracts, Stages 3–8) |
| Optional Supabase Realtime for messages | Polling every 4 seconds | Simpler and reads stay authoritative; Realtime is unused (Stage 11) |
| `games.atmosphere` attribute | Removed | Team decision A13 |
| Sport and location as free values | Reference tables `sports`, `locations`, `location_sports`; a game's sport must be offered at its location | Decision-log A07 |
| `reports.target_type` + `target_id` | Two typed foreign keys (`game_id`, `message_id`), exactly one set | No unchecked polymorphic id |
| Service-role key on Vercel for admin tasks | No secret key on Vercel at all; the administrator role is set in the SQL editor | Least privilege |
| Separate preview, staging and production environments | Pull requests build no previews; one hosted environment serves as staging and production | Free-plan limits; decision-log A18 |
| Vercel default region | Functions in `pdx1`, next to the database | The first load test failed with `iad1` (Stage 13) |

## 10. Technology versions

| Area | Technology |
|---|---|
| Runtime | Node.js 24 LTS, npm 11 |
| App | Next.js 16.4.5 (App Router, Cache Components), React 19.3.0, TypeScript 5.9, Tailwind CSS 4 |
| Data | Supabase (PostgreSQL 17, Auth, Storage), `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.119.0, zod 4.6.7 |
| Images | sharp 0.35.5 |
| Tests | Vitest 5.1, Playwright 1.65, `@axe-core/playwright` 4.14, Supabase CLI 3.0 with Docker |
| Hosting | Vercel Hobby, Supabase Free, Resend Free, GitHub Actions |

The diagrams in this document are generated from `scripts/final-package/diagrams.py` (`python scripts/final-package/diagrams.py` redraws them into `docs/diagrams/`).
