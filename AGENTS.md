# Bronco Pickup — instructions for AI coding agents

This file is for agents that read `AGENTS.md` (Codex, Cursor and others). The project's agent rules live in [`CLAUDE.md`](CLAUDE.md); follow them exactly, including the reading order at the start of every chat.

Git, in short (full rules in [`CONTRIBUTING.md`](CONTRIBUTING.md)):

- Create a branch from the latest `main` before editing, named `type/short-description` (e.g. `feat/stage-06-discovery`).
- Commit messages and PR titles use Conventional Commits: `type(scope): summary`.
- Commit only when the user asks. Push and open a PR into `main`; never push to `main` or merge.
- No AI attribution in commits, tags or PRs (no `Co-Authored-By` trailers or "Generated with" lines).

App-specific notes for the Next.js app are in `app/AGENTS.md`.
