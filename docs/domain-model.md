# Bronco Pickup — Domain model and ER diagram (as built)

CS 4800.02 Software Engineering · Fall 2026 · Final-project package, 2026-12-10

Part of the Requirements Specification. Source of truth: the 14 migrations in `app/supabase/migrations/` (the newest is `20261128120000_reporting_moderation.sql`) and the TypeScript types in `app/src/application/` and `app/src/domain/`.

## ER diagram

![ER diagram](diagrams/er-diagram.svg)

## Domain objects

| Object | Table | What it is | Key rules |
|---|---|---|---|
| Account | `auth.users` (Supabase Auth) | Email, password hash, confirmation | Only addresses ending exactly in `@cpp.edu` (hook and trigger); must be confirmed before the app treats it as a student |
| Student profile | `profiles` | One per account: display name (1–80), bio (≤ 500), preferred sports with one skill level each, optional photo, role | Created by a trigger when the account is created (`ensure_profile` retries); role `student` or `administrator`, never editable by the student |
| Avatar | `storage.objects`, bucket `avatars` | The profile photo | Stored as `<user id>/<uuid>.webp`, 512×512, re-encoded on the server; visible to signed-in students only |
| Sport, location | `sports`, `locations`, `location_sports` | Fixed lists (13 sports, 4 campus locations) and which sports each location offers | Labels are demo meeting points; nothing is reserved (decision-log A07) |
| Game | `games` | Title (1–120), sport, description (1–2000), start time, location, skill level (beginner, intermediate, advanced, all levels), max players (2–30) | Organizer and status set by the database; the sport must be offered at the location; editable by its organizer until it starts |
| Participation | `participations` | A student's place in a game | One row per (game, student); the organizer always has one; the count never exceeds max players |
| Message | `messages` | A game-room message (1–2000 characters, plain text) | Only current participants read it; only before the start can they post; a repeated request id returns the same message |
| Report | `reports` | A student's report of one game or one message, with a reason (1–1000) | Exactly one target; one report per student and target; only administrators see and resolve reports |

## Relationships

- An account has exactly one profile.
- A profile organizes any number of games, and joins any number of games through participations (many-to-many).
- A game has many participations (at most `max_players`) and many messages.
- A profile writes many messages and files many reports.
- A report points at one game **or** one message, and is resolved by at most one administrator.
- A game names one sport and one location, and that pair must exist in `location_sports`.

## Game lifecycle

The database stores only `active` or `removed`. Everything else is derived from committed rows and the database clock each time a game is read (decision D05):

| Shown status | Rule |
|---|---|
| Open | active, start in the future, participants < max players |
| Full | active, start in the future, participants = max players |
| Started (past) | active, start time reached: no joining, leaving, editing or posting; message history stays readable for participants |
| Removed | removed by an administrator: gone from discovery, details, My Games and the room for everyone but the moderation queue |

There is no cancellation (decision-log A05) and no message editing or deleting by students.

## How the domain appears in the code

| Database | TypeScript type (`app/src`) |
|---|---|
| a `games` row with counts | `GameSummary`, `DiscoveryCard`, `MyGameCard`, `GameDetail` (`application/dto.ts`) |
| a `profiles` row (limited) | `PersonRef` (others), `OwnProfile` (yourself) |
| the result of `join_game` / `leave_game` | `ParticipationResult` |
| a `messages` row | `GameMessage` (`application/messages.ts`) |
| a `reports` row with its evidence | `ModerationReport` (`application/moderation.ts`) |
| the vocabularies | `Sport`, `Location`, `SkillLevel` (`domain/vocabulary.ts`) |

The class and type diagrams are in the Technical Design Specification, section 5.

## Changes from the team's original data model

The original model (Software Architecture Specification, 5 October 2026) had `games.atmosphere` (removed, decision-log A13), free-text sport and location (now reference tables, A07), and reports with `target_type` + `target_id` (now two typed foreign keys with a check that exactly one is set).
