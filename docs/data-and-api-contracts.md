# Bronco Pickup Data and API Contracts

These are target contracts for an independent build. No database, route, RPC or migration implementation is included in this starter package. Implement and verify each interface before claiming it works.

## Entities and relationships

Use UUID identifiers, UTC timestamps, foreign keys and database checks. Server/database owns IDs, actors, timestamps, roles and lifecycle fields.

- auth.users: Supabase owns credentials and private email. One user has one profile, organizes many games, joins many games and authors many messages/reports.
- profiles: id references auth.users; display_name, optional avatar_path, bio, preferred_sports array, skill_levels JSON map, role student/administrator, created_at, updated_at. Role cannot be changed by the profile update operation.
- games: id, organizer_id references profiles, title, sport, description, starts_at, location, skill_level, atmosphere, max_players, status active/removed, created_at, updated_at, removed_at, removed_by. Required description is retained.
- participations: game_id references games, user_id references profiles, joined_at; composite primary key (game_id,user_id). Count rows, never maintain an independent browser-owned participant total.
- messages: id, game_id, author_id, body, created_at, removed_at, removed_by. Stable ordering by (created_at,id). No student message edit/delete operation in MVP.
- reports: id, reporter_id, game_id nullable, message_id nullable, reason, status pending/dismissed/removed, created_at, resolved_at, resolved_by. Exactly one target foreign key is nonnull. Partial unique constraints per reporter/game and reporter/message. Use restricted deletion/soft removal to preserve review evidence.

Relationship outline: auth.users 1→1 profiles; profiles 1→many games as organizer; profiles many↔many games through participations; games 1→many messages; profiles 1→many messages/reports; each report references exactly one game or message and optionally a resolving administrator.

Index discovery by (status,starts_at,id), sport/location with starts_at as justified by query plans; index participations(user_id,game_id), messages(game_id,created_at,id), and reports(status,created_at,id). Foreign keys and indexes do not replace RLS.

## Transaction contracts

Planned PostgreSQL RPC names:

- create_game(input, request_id): validate eligible confirmed actor and fields; atomically insert game plus organizer participation. A unique (organizer_id,request_id) makes uncertain network retries return the same game; reject reuse with a different payload. Do not accept organizer/status from client.
- update_game(game_id,input,expected_updated_at): lock game, verify ownership/future/active and optimistic version, validate fields and attendance under lock; save or return conflict. Organizer/status remain immutable.
- join_game(game_id): lock game, validate eligible actor and active/future; if already a member return unchanged success; otherwise check count < capacity and insert one membership. Return membership/count/capacity/availability.
- leave_game(game_id): lock game, validate active/future and actor not organizer; delete only actor membership, with absent membership an unchanged success. Return committed count.
- send_message(game_id,body,request_id): lock game then verify active/future/current membership and insert with unique author/request_id for safe retry; no user-supplied author.
- submit_report(target_type,target_id,reason): check actor's target visibility at write time, insert report or acknowledge existing reporter/target pair; never expose queue data.
- resolve_report(report_id,action): verify trusted role; serialize target removal with the target game lock (also for message removal), then lock report, recheck state and atomically dismiss or remove and resolve. Repeated identical resolution succeeds unchanged; conflicting resolution returns conflict.

All functions fix search_path, minimize grants and validate auth.uid() if elevated execution is required. No ordinary direct game/membership mutations can bypass these invariants. Profile/message/report writes are similarly constrained to approved operations. Lock order for multirow operations is game, then message if needed, then report. A transaction error rolls back all writes. Reads/counts use committed records; database time determines future status.

## Page routes

- / redirects to /games; /games provides public discovery/search/filters.
- /games/[id] shows public permitted details/roster. /games/[id]/room is participant-only history and future-game composer.
- /register, /sign-in, /forgot-password, /reset-password and /auth/callback handle accounts/confirmation/recovery.
- /games/new and /games/[id]/edit require authenticated student and ownership where applicable.
- /my-games and /profile require authenticated student; /admin/reports requires trusted administrator.

## Application endpoints

Use route handlers with matching application services; server-rendered pages call the same services directly where appropriate. Mutations accept same-origin requests with session validation and CSRF protection suitable for cookie sessions; no GET changes state.

- GET /api/games: query q (0–100 chars), sport, date (campus YYYY-MM-DD), location, skill, atmosphere, availability all/open, limit default 20 maximum 50, opaque cursor. AND all filters; search case-insensitive title/sport/location. Future active only. Sort (starts_at,id), cursor includes sort tuple and query identity.
- GET /api/games/[id]: active game details and safe roster. Removed/missing share NOT_FOUND for ordinary users. Past direct reads are permitted.
- POST /api/games: full validated create fields and request_id UUID; return committed detail DTO and ID.
- PATCH /api/games/[id]: full editable fields and expected_updated_at; return updated committed detail DTO.
- POST /api/games/[id]/join and /leave: no actor in body; return committed participation result.
- GET /api/my-games: authenticated future active hosted/joined games, deduplicated, ordered as discovery; same bounded pagination.
- GET/PATCH /api/profile: own complete profile; update allowlist excludes id/role/email/timestamps. Roster projection exposes only id/display_name/avatar reference.
- POST /api/profile/avatar: authorized image upload with D06 checks, returns owned avatar reference; replace/remove previous owned file safely after successful profile update.
- GET /api/games/[id]/messages: current member only, newest page with older cursor, limit default 30 max 100; display chronologically. Filter removed messages.
- POST /api/games/[id]/messages: body and request_id; return saved message DTO.
- POST /api/reports: target_type game/message, target_id UUID, reason; return report acknowledgment ID only.
- GET /api/admin/reports: administrator only, pending/resolved filter, bounded cursor pages; permitted target context including removed records.
- POST /api/admin/reports/[id]/resolve: action dismiss/remove; administrator only.
- Authentication uses Supabase Auth through a trusted application wrapper and provider-side eligibility enforcement. Do not introduce a parallel credential database.

Create input includes title/sport/description/local_date/local_time/timezone America/Los_Angeles/explicit offset when ambiguous/location/skill_level/atmosphere/max_players. Normalize to UTC using D04 and reject inconsistent timezone/offset data. Unknown fields are rejected. Validation limits/vocabulary are D06. Return dates as ISO UTC timestamps, never relative prototype strings.

## Responses and errors

Successful HTTP responses use {data: DTO}; lists include {items,next_cursor}. Errors use {error:{code,message,field_errors?}} without SQL, credentials, token values or stack traces. Categories: VALIDATION 422, UNAUTHENTICATED 401, FORBIDDEN 403, NOT_FOUND 404, FULL/STARTED/VERSION_CONFLICT/IDEMPOTENCY_CONFLICT 409, RATE_LIMITED 429, UNAVAILABLE 503 and INTERNAL 500. Translate provider errors consistently. Preserve form data on failures; show no success until commit. Transport failure after a write is uncertain and must use idempotent retry or committed-state refresh.

Counts and details may change between requests; refresh after mutations and on focus. Private responses are not shared-cacheable; clear viewer data on identity changes. Never log message bodies, credentials, access tokens or private email unnecessarily.

## Actor and operation authorization

- Visitor: discover, filter and active game details with counts only, no names (amended by decision-log A03); register/sign in/recover account. All protected mutations, full profiles, schedules, messages and reports denied.
- Confirmed student: visitor reads, own profile read/edit/avatar, create, own join/leave before start, own schedule, report visible targets. No other student's profile edits or game edits; no queue/removal access.
- Organizer: student permissions plus own future active game edit; mandatory membership, no self-leave. Does not gain administrator privileges.
- Current participant: reads active-game messages (including past history); posts only before start. Leaving revokes access. Nonparticipants get no history through UI, API, direct table access or subscriptions.
- Administrator: trusted report queue/target review and report resolution/removal. No arbitrary student profile edits, game edits or messages merely because of the role. May use normal student operations when independently eligible.
- Removed game: ordinary access denied regardless of former membership/ownership. Related reports/review remain administrator-only.

RLS applies to all exposed tables; expose limited profile projections through an audited safe query/function, never a view that accidentally bypasses underlying policies and leaks private columns. Prevent role escalation through direct updates, signup metadata, Storage or RPC parameters. Refresh/membership rules from D07–D09 apply to every data path.
