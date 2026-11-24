# Team status — Stage 10

Updated: 2026-11-23

## Done

- Removed the `atmosphere` game field from the active application contract: forms, discovery filters/URLs, DTOs, cards, details, My Games, fixtures and application tests.
- Added the Stage 10 database migration to remove the `games.atmosphere` column and update dependent database functions.
- Updated the decision log, contracts, roadmap, progress checklist and traceability documentation.
- Local non-Docker checks pass: lint, TypeScript typecheck, 431 unit tests and production build.

## Still needed

- Run the migration and database integration tests with Docker/Supabase.
- Run browser tests after the local stack is available.
- Review the changes on the Stage 10 branch before merging.

## Important scope note

The ZIP workspace also contains unfinished Stage 11 messaging work. Copy only the Stage 10 files into the Stage 10 branch unless the team explicitly wants messaging included.
