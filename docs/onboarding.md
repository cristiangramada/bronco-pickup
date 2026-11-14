# Onboarding — working on Bronco Pickup with an AI agent

For teammates joining the project. It takes you from a fresh machine to your first pull request. The rules your AI agent follows are in [`AGENTS.md`](../AGENTS.md); what to work on is in [`roadmap.md`](roadmap.md).

## 1. Get access

1. Accept the GitHub invitation to `cristiangramada/bronco-pickup` (check your email or https://github.com/notifications).
2. Set your Git identity to an email that is **verified on your GitHub account**. Otherwise your commits won't count as yours on GitHub.

   ```bash
   git config --global user.name "Your Name"
   ```

   ```bash
   git config --global user.email "you@example.com"
   ```

   Check which emails are verified at https://github.com/settings/emails.

## 2. Install

| Tool | Version | Notes |
|---|---|---|
| Git | any recent | |
| Node.js | **24 LTS** | the app refuses other majors; `app/.nvmrc` says `24` |
| Docker Desktop | running | runs the local Supabase stack (database, Auth, Storage, test inbox) |
| Your AI agent | Codex, Antigravity, Claude Code… | it must be able to read the repository and run terminal commands |

## 3. Set up the project

```bash
git clone https://github.com/cristiangramada/bronco-pickup.git
```

```bash
cd bronco-pickup/app
```

```bash
npm ci
```

Start Docker Desktop and wait until it says it's running, then:

```bash
npm run db:start
```

```bash
npm run env:local
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Open http://localhost:3000.

- **Demo accounts:**
  - `demo-organizer-a@cpp.edu`;
  - `demo-student-b@cpp.edu`;
  - `demo-student-c@cpp.edu`;
  - `demo-admin-d@cpp.edu` (administrator).

  The password is `LOCAL_SEED_PASSWORD` in your own `app/.env.local`.
- **Your database and secrets are yours.** `app/.env.local` and the local database exist only on your machine. Nobody shares or commits them.
- **Check that everything works** before starting your stage:
  - `npm run check`;
  - `npm run test:db`;
  - once, `npx playwright install chromium`;
  - `npx playwright test`.

More setup details and troubleshooting: the root [`README.md`](../README.md). Code map: [`app/README.md`](../app/README.md).

## 4. Start your stage with your agent

Pick your item from [`roadmap.md`](roadmap.md), then start a new agent session in the repository folder and give it a first message like this, with your stage filled in:

> Read AGENTS.md and follow it. Then read the files it lists for the start of a session. I'm `<your GitHub username>` and I'm doing Stage `<NN>` (`<item>`) from docs/roadmap.md. Create the branch from the latest main first, then show me your plan before you change anything.

- **Codex** reads `AGENTS.md` by itself.
- **Antigravity** reads `GEMINI.md`, which points to `AGENTS.md`. If it doesn't pick it up, the first message above covers it.
- **Claude Code** reads `CLAUDE.md`, which imports `AGENTS.md`.

During the stage, you're the approver. Your agent stops after the stage and waits for you; read what it reports and ask for changes.

## 5. Finish your stage

Your agent's work is done when:

1. The checks it ran are listed with real results: `npm run check`, plus `npm run test:db` and `npx playwright test` when the stage touches data or pages.
2. It wrote `docs/phase-handoffs/stage-NN.md` from [`phase-handoffs/TEMPLATE.md`](phase-handoffs/TEMPLATE.md).
3. It updated [`progress-checklist.md`](progress-checklist.md), [`roadmap.md`](roadmap.md) and [`requirements-traceability.md`](requirements-traceability.md).

Then tell it to commit, push and open the pull request. **Before you open the PR, check the commits for AI attribution:**
```bash
git log main..HEAD --format=%B
```
There must be no `Co-authored-by` or "Generated with" lines. Some tools add them by default.

## 6. Review and merge

- **Ask a teammate to review your PR.** GitHub doesn't enforce an approval, but every PR should get one look from someone else.
- **CI must pass** before merging: the `app` and `integration` checks. `main` can't be merged into otherwise.
- **Once CI is green and a teammate has looked, you merge your own PR.** Use **Create a merge commit**, or squash with the PR title as the message.
- **After the merge:**
  ```bash
  git checkout main && git pull
  ```
  Then delete your local branch, and update the roadmap's status if your agent didn't.

## Working at the same time as others

The stages run mostly in sequence (Garrison, then Jennifer, then Cristian). Some work still overlaps, such as the early staging deploy and fixes. `AGENTS.md` → "Working in parallel" covers migrations, generated types and shared docs. The short version:
- merge the latest `main` into your branch before your PR;
- run `npm run db:reset` and `npm run db:types` after merging;
- tell the others in the PR if you changed shared components.
