# Bronco Pickup — web app

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript 5.9 · Tailwind CSS 4 · Supabase (from Stage 2).
Project status and plan: `../docs/progress-checklist.md`, `../docs/implementation-plan.md`.

## Requirements

- Node.js 24 LTS (`.nvmrc`; `engines` enforces `>=24 <25`) and npm 11.
- From Stage 2: Docker Desktop running (for the local Supabase stack).

## Setup

```bash
cd app
npm ci
cp .env.example .env.local   # values may stay blank in Stage 1
npm run dev                  # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint (zero warnings allowed) |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Vitest unit/component tests |
| `npm run test:coverage` | Unit tests with V8 coverage |
| `npm run test:e2e` | Playwright (builds and serves on port 3100; run `npx playwright install chromium` once) |
| `npm run check` | lint + typecheck + unit tests + build |

## Source layout (layers)

```
src/
  app/            Presentation: routes, layouts, route handlers (src/app/api/*)
  components/     Presentation: ui/ primitives, layout/ shell, games/ cards
  features/       Feature-specific presentation (preview/ = labeled sample data only)
  application/    Use cases, DTOs, error contract (no React/DB imports)
  domain/         Pure rules: vocabulary, lifecycle (no React/Next/Supabase imports)
  data/           Supabase adapters (added from Stage 2)
  config/         Environment validation: env.public.ts (browser-safe), env.server.ts (server-only)
  lib/            Small pure helpers (campus time, contrast, cn)
```

Rules: pages call application services; domain modules stay framework-free; database access lives only in `src/data/`; the secret key is read only in `server-only` modules and never used for ordinary student requests.

## Health checks

- `GET /api/health` — liveness (server up). No config or secrets.
- `GET /api/health/ready` — readiness. 503 until Supabase is configured; a database round-trip is added in Stage 2.

## Design preview

`/preview` shows reusable components with **clearly labeled sample data**. It is not linked from the main navigation and nothing on it is saved.
