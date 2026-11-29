# Bronco Pickup Data and API Contracts

These are target contracts for an independent build. No database, route, RPC or migration implementation is included in this starter package. Implement and verify each interface before claiming it works.

## Entities and relationships

Use UUID identifiers, UTC timestamps, foreign keys and database checks. Server/database owns IDs, actors, timestamps, roles and lifecycle fields.

- auth.users: Supabase owns credentials and private email. One user has one profile, organizes many games, joins many games and authors many messages/reports.
- profiles: id references auth.users; display_name, optional avatar_path, bio, preferred_sports array, skill_levels JSON map, role student/administrator, created_at, updated_at. Role cannot be changed by the profile update operation.
- games: id, organizer_id references profiles, title, sport, description, starts_at, location, skill_level, max_players, status active/removed, created_at, updated_at, removed_at, removed_by. Required description is retained. Atmosphere was removed by the Stage 10 migration.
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

- GET /api/games: query q (0–100 chars), sport, date (campus YYYY-MM-DD), location, skill, availability all/open, limit default 20 maximum 50, opaque cursor. AND all filters; search case-insensitive title/sport/location. Future active only. Sort (starts_at,id), cursor includes sort tuple and query identity.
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

Create input includes title/sport/description/local_date/local_time/timezone America/Los_Angeles/explicit offset when ambiguous/location/skill_level/max_players. Normalize to UTC using D04 and reject inconsistent timezone/offset data. Unknown fields are rejected. Validation limits/vocabulary are D06. Return dates as ISO UTC timestamps, never relative prototype strings.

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

---

# Amendment — Stage 2 implementation, 2026-11-05

Records where the implemented schema refines the target contracts above (A01–A08 applied). Source of truth: `app/supabase/migrations/`.

- **Reference data (A07):** `sports(id, name, sort_order)`, `locations(id, name, sort_order)` and `location_sports(location_id, sport_id)`. Ids are stable snake_case slugs (e.g. `indoor_soccer`, `tennis_courts`); labels can be corrected by migration. `games` stores `sport_id` and `location_id`, with a composite foreign key to `location_sports`, so a game can never name a sport its location doesn't offer.
- **Vocabulary values:** game `skill_level` ∈ `beginner|intermediate|advanced|all_levels` (A08); profile `skill_levels` values ∈ `beginner|intermediate|advanced`, keys ⊆ `preferred_sports` (sport ids). Labels live in `app/src/domain/vocabulary.ts`.
- **games** adds `create_request_id` + `create_request_hash` (unique per organizer) for create idempotency. They are not readable through the API.
- **RPC signatures:** `create_game(p_input jsonb, p_request_id uuid)`, `update_game(p_game_id uuid, p_input jsonb, p_expected_updated_at timestamptz)`, `join_game(p_game_id uuid)`, `leave_game(p_game_id uuid)`. Added: `get_game(p_game_id uuid)` (A03-safe details for every caller), `ensure_profile()` (D07 bootstrap retry), `health_check()`. `p_input` keys: `title, sport, description, local_date, local_time, timezone, utc_offset?, location, skill_level, max_players`; unknown keys are VALIDATION errors.
- **Error convention:** functions raise SQLSTATE `P0001` with message = contract code, detail = user text, hint = JSON field errors. `app/src/data/errors.ts` maps these (and privilege/JWT/network errors) to the response contract.
- **Version token:** `update_game` compares the exact `updated_at` value. DTOs expose it unmodified as `version`; `updatedAt` is the ISO display value. `updated_at` moves only when an editable field changes (A06 "Updated" note = `is_updated`).
- **Visitor projection (A03):** visitors get no column privilege on `games.organizer_id`. `get_game` returns `organizer`, `participants` and `viewer` as null unless the caller is a confirmed `@cpp.edu` student. `participations` and `profiles` aren't readable by visitors at all.
- **Privileges:** default Supabase grants are revoked. `service_role` has no table privileges. Trusted maintenance (administrator provisioning, fixtures) runs as the database owner. Administrator provisioning: `app_private.set_administrator(email, bool)`, owner-only, not exposed by the API.
- **Avatars:** private Storage bucket `avatars` (JPEG/PNG/WebP, 2 MiB). Readable by confirmed students only (A03), writable only under `<user id>/`. `profiles.avatar_path` must start with the owner's id.
- **Password length:** Supabase Auth rejects passwords over 72 characters. A02's 128 maximum is not achievable with this provider; the range is 8–72, confirmed by the owner as decision-log A09.

---

# Amendment — Stage 3 implementation, 2026-11-05

Records how authentication was implemented against the contracts above (D01, D07, A01, A03, A09, A10). No database migration was added in Stage 3.

- **Account routes:** `/register`, `/sign-in`, `/forgot-password`, `/reset-password` and `/auth/callback` as listed above, plus **`/auth/confirm`**: the landing page for links in confirmation and reset emails. Opening it changes nothing; a button posts the one-time token hash, so mail scanners that pre-open links can't use them up. `/auth/callback` remains as the fallback for PKCE `?code=` links.
- **Form submissions are Server Actions**, not JSON route handlers. Next.js accepts them only as same-origin POSTs (Origin checked against Host), which is the CSRF protection for the cookie session. Each action derives identity from the session cookie and never accepts a user id. Results use the same codes as the error contract (`VALIDATION`, `UNAUTHENTICATED`, `FORBIDDEN`, `RATE_LIMITED`, `UNAVAILABLE`, `INTERNAL`) with field errors; passwords are never echoed back.
- **Sessions:** `@supabase/ssr` cookie sessions. `src/proxy.ts` refreshes the cookies on every page request and sends visitors on protected routes to `/sign-in?next=<path>`. Pages and actions then validate the session with the Auth server (`auth.getUser`, which also rejects revoked sessions). Sign-out revokes this browser's refresh token and clears the cookies.
- **Viewer resolution:** a session counts only when its email is confirmed and exactly `@cpp.edu` (otherwise the caller is a visitor, A03). The role comes from the RLS-protected `profiles` row, never from metadata. A missing profile triggers one server-side `ensure_profile()` retry; if that fails the student sees a retry/sign-out panel and dependent pages stay locked (D07).
- **Return paths (D07):** only local paths are accepted. Absolute, protocol-relative, backslash, control-character (also percent-encoded) and account-page targets fall back to `/games`. An absolute URL on the app's own origin, as Supabase echoes it back in email links, is reduced to its path.
- **No account discovery:** registering an existing address, requesting a reset for an unknown address and resending a confirmation all give the same answer as the normal case. A sign-in for an unconfirmed account says so, because the provider reports it.
- **Password reset:** the recovery link sets a 15-minute httpOnly marker cookie bound to the user; `/reset-password` and its action require it. Supabase records confirmation and recovery links as the same sign-in method, so the session alone can't distinguish them. Reset goes through the same eligible inbox, so it doesn't bypass eligibility or confirmation.
- **Cross-tab consistency:** each tab records an opaque account key (user id or `visitor`) in `localStorage`; when another tab changes it, the tab clears `bp:`-prefixed session storage and re-renders from the server.

---

# Amendment — Stage 4 implementation, 2026-11-05

Records how profiles and avatars were implemented against the contracts above (FR-02, D02, D06, A03, A08). Source of truth: `app/supabase/migrations/20261105000700_profile_avatars.sql` and the `profile*` / `avatar*` modules in `app/src/{domain,application,data}/`.

- **Routes:** `/profile` (signed-in student; own full profile).
  - Instead of `GET/PATCH /api/profile` and `POST /api/profile/avatar`, the page reads the profile on the server and the forms post to **Server Actions**: `saveProfileAction`, `uploadAvatarAction` and `removeAvatarAction` in `src/features/profile/actions.ts`. The reason is the same as Stage 3: same-origin POSTs give CSRF protection for the cookie session.
  - The actions take no user id, role or email. Identity comes from the session, and every write runs as the student under RLS.
  - Results use the error contract codes, with field errors for `displayName`, `bio`, `sports`, `skill_<sport id>` and `avatar`.
- **Added route:** `GET /api/avatars/<user id>/<object id>.webp` serves an avatar to signed-in, confirmed students only.
  - Anything else (visitors, malformed or missing paths) gets the same 404.
  - Responses are always `image/webp`, with `nosniff`, a sandboxing CSP, `Cross-Origin-Resource-Policy: same-origin` and `Cache-Control: private, max-age=3600`.
  - Storage RLS checks the caller again.
- **Profile model (A08):**
  - `skill_levels` holds exactly one level (`beginner|intermediate|advanced`) for **every** preferred sport. The app requires this; the database still allows keys ⊆ `preferred_sports`.
  - Preferred sports are stored in canonical sport order.
  - The bio is stored with LF line breaks, and its 500-character limit is counted after that conversion.
- **Editable fields:** `display_name`, `bio`, `preferred_sports` and `skill_levels`; `avatar_path` only through the avatar actions. The email is shown read-only to its owner. The role is shown but never editable.
- **Avatar processing (D06):**
  - Accepted uploads: JPEG, PNG or WebP up to 2 MiB, identified by magic bytes, not the declared type.
  - Each upload is fully decoded with libvips (`sharp`). The decoded format must match the magic bytes, the image must be at least 16×16 px and at most 40 MP.
  - EXIF orientation is applied, then the image is re-encoded to a 512×512 WebP with no metadata (first frame only). Only that output is stored.
  - The Server Action body limit is raised to 2200 KB for this.
- **Storage (narrowed):**
  - Bucket `avatars` accepts `image/webp` only (2 MiB).
  - Insert requires an eligible student, the name `<own id>/<lower-case uuid>.webp`, and fewer than 3 existing objects in the folder.
  - The update policy was dropped, so objects are immutable. Replacing a photo means: store the new object, update the profile, then delete the old object.
  - Read (confirmed students) and delete (own folder) policies are unchanged.
- **`profiles.avatar_path`:** must match the same name pattern for the row's own id (constraint `profiles_avatar_path_owned`) and must name an existing object (trigger `profiles_avatar_exists`). New helpers: `app_private.is_avatar_object_name`, `app_private.avatar_object_count`, `app_private.avatar_object_exists`.
- **Replacement/removal cleanup:**
  - If the profile update fails after an upload, the new object is deleted again.
  - Leftovers from failed cleanups are deleted before the next upload.
  - Removal clears `avatar_path` first, then deletes the object.
- **Public projection unchanged:** other students see `id`, `display_name` and `avatar_path` through `get_game` only. Visitors see neither names nor avatars (A03). There is no public profile route.

---

# Amendment — Stage 5 implementation, 2026-11-06

Records how game creation and editing were implemented against the contracts above (FR-05, FR-06, D03, D04, D06, A04, A06, A07, A08). No database migration was added; `create_game`, `update_game` and `get_game` from Stage 2 are used unchanged.

- **Routes:** `/games/new` (signed-in student), `/games/[id]/edit` (signed-in student; the form is shown only to the organizer of a game that hasn't started) and `/games/[id]` (public details at the game's stable URL; see below).
  - Instead of `POST /api/games` and `PATCH /api/games/[id]`, the forms post to **Server Actions**: `createGameAction` and `updateGameAction` in `app/src/features/games/actions.ts`. Same reason as Stages 3–4: same-origin POSTs give CSRF protection for the cookie session.
  - The actions take no organizer id, status or timestamps. Hidden fields carry only the create `request_id`, or the game id and version token for an edit; the database authorizes every write as the session user.
- **Use cases:** `createGame`, `updateGame` and `loadGameForEdit` in `app/src/application/games.ts`. Field rules in `app/src/domain/game-rules.ts`; campus time conversion in `app/src/domain/campus-local-time.ts` (mirrors `app_private.campus_local_to_utc`).
- **Form field names:** `title, sport, description, localDate, localTime, utcOffset, location, skillLevel, maxPlayers`. The game repository maps the database's snake_case field errors (`local_time`, `max_players`, …) to these names, so `AppError.fieldErrors` from `createGame`/`updateGame` now use the form names.
- **Results:** `{ ok: true, gameId, message, unchanged? }` or `{ ok: false, code, message, fieldErrors?, values, requestId?, latest? }`, with the error-contract codes. Input is always echoed back on failure.
- **Create idempotency:** the page issues one `request_id` (UUID) per page load. Retries after a double submit or a lost response reuse it and get the same game. After `IDEMPOTENCY_CONFLICT` (the same form already published a game with other details) the result carries a fresh `request_id`, so publishing again creates a separate game only when the student chooses to.
- **Edit versioning:** the form sends `GameDetail.version` unchanged. On `VERSION_CONFLICT` the result includes the latest saved values and version; the form lists what differs and offers "Load the latest details" or "Save my edits over them". Nothing is overwritten without that explicit choice. A save that changes nothing (version unchanged) is reported as "Nothing changed".
- **Campus time (D04):** the form shows campus time regardless of the device zone, previews the resulting start, flags spring-forward gaps, and shows a PDT/PST choice only for the repeated fall-back hour. `utcOffset` is sent only when the time is ambiguous.
- **Details page:** `/games/[id]` reads `get_game` (organizer, roster and viewer only for confirmed students, A03) and shows the A06 "Updated <campus time>" note, availability, status and an Edit link for the organizer before the start. Missing, removed and malformed ids share one "This game isn't available" view. This basic view delivers phase 04's "read back through its stable URL"; the full FR-07 page, discovery and join/leave remain Stages 6–7.

---

# Amendment — Stage 6 implementation, 2026-11-06

Records how discovery and details were implemented against the contracts above (FR-03, FR-04, FR-07, D04, D05, A03, A07, A08). Source of truth: `app/supabase/migrations/20261106000100_discovery.sql`, `app/src/domain/discovery-rules.ts`, `app/src/application/discovery.ts`, `app/src/data/discovery-repository.ts`.

- **Route:** `/games` is the public discovery page. Instead of `GET /api/games`, the server-rendered page calls the `discoverGames` use case directly ("server-rendered pages call the same services directly"); no JSON route handler was added because nothing else consumes one yet. The URL is the query: `/games?q=&sport=&date=&location=&skill=&availability=open&cursor=`. Unset filters are left out of the URL.
- **RPC:** `list_games(p_query text, p_sport text, p_date date, p_location text, p_skill text, p_open_only boolean, p_limit integer, p_cursor_starts_at timestamptz, p_cursor_id uuid, p_direction text)` → `{ items, has_more, total }`. `security definer`, `search_path = ''`, executable by `anon` and `authenticated` only.
  - **Rows:** future (`starts_at > now()`, database time) and `active` only. Removed and started games are never listed (D05).
  - **Card fields:** `id, title, sport, starts_at, location, skill_level, max_players, participant_count, spots_left, status (open|full), organizer`. `organizer` is `{id, display_name, avatar_path}` for confirmed students and `null` for visitors (A03). No organizer id column, emails, descriptions, messages, request ids or moderation fields.
  - **Validation:** unknown sport/location/skill, a search over 100 characters or 10 words, a limit outside 1–50, half a cursor or an unknown direction are `VALIDATION` errors with field errors (`q`, `sport`, `location`, `skill`, `limit`, `cursor`). Values are refused, never guessed.
  - **Search:** whitespace collapsed, lower-cased, split into distinct words; every word must appear (substring) in the title, the sport label or the location label. Matching uses `position()`, so `%`, `_` and `\` are literal.
  - **Filters** are ANDed. `date` is a campus date: campus midnight to the next campus midnight, each converted to UTC separately (23/25-hour days on DST changes, D04). `p_open_only` keeps games with `participant_count < max_players`.
  - **"All levels" rule (decision-log A12, confirmed by the owner 2026-11-06):** a Beginner/Intermediate/Advanced filter also matches games marked All levels; the All levels filter matches only All levels games. One definition in SQL (`app_private.skill_filter_matches`) and one in the domain (`skillFilterMatches`); tests check they agree.
  - **Order and paging:** `(starts_at, id)` ascending, keyset pages. Availability and every other filter apply before the page is cut. `total` counts every match (ignoring the cursor) from the same snapshot as the page. Page size default 20, maximum 50 (the app always asks for 20).
- **Cursors:** opaque `v1.<n|p>.<base64url exact starts_at>.<id>.<filters fingerprint>`, built and checked by the application layer. The fingerprint is the "query identity": a cursor used with other filters, or a malformed one, restarts at the first page with a notice. `n` cursors continue after a page (Later games), `p` cursors before it (Earlier games). The exact database timestamp text is kept, so microsecond starts can't skip or repeat rows.
- **Details (`/games/[id]`):** still `get_game` (Stage 2), unchanged. The page now shows date/time, sport, location, skill level and status as separate fields, plus description, organizer, roster (confirmed students only), capacity, attendance and spots left. Past games stay readable by direct link; removed/missing/malformed ids share "This game isn't available".
- **Freshness:** discovery and details re-render from the server when the tab regains focus (at most every 15 s). A displayed open spot is labelled advisory; joining (Stage 7) is the only commit.
- **Indexes:** no new index. Plans from the Stage 6 baseline (`app/scripts/discovery-baseline.mjs`, 3,000 games) use `games_sport_starts_idx` for sport filters and `participations_pkey` for counts; unfiltered listings scan `games` because most rows match.

---

# Amendment — Stage 7 implementation, 2026-11-06

Records how join and leave were implemented against the contracts above (FR-08, FR-09, D03, D05, D08, A04). Source of truth: `app/supabase/migrations/20261106000200_participation.sql`, `app/src/application/participation.ts`, `app/src/features/participation/`.

- **Route and transport:** join and leave happen on `/games/[id]`. Instead of `POST /api/games/[id]/join` and `/leave`, the page calls the **Server Actions** `joinGameAction(gameId)` and `leaveGameAction(gameId)` (same-origin POSTs give CSRF protection for the cookie session, as in Stages 3–6). The only input is the game id. No actor, count or status is sent.
- **RPCs:** `join_game(p_game_id uuid)` and `leave_game(p_game_id uuid)` keep their Stage 2 signatures, result shape (`game_id, is_member, changed, participant_count, max_players, spots_left, status`), grants (`authenticated` only) and locking protocol. One change: the start-time check now uses `clock_timestamp()` after the game lock is held, not `now()` (the transaction start). A call that began before kickoff and waited for the lock past it is now `STARTED`. Before, it could commit after the start.
- **Use case:** `changeParticipation(repo, "join" | "leave", gameId)` returns one outcome:
  - Committed: `joined`, `left`.
  - Unchanged successes (idempotent retries): `already_joined`, `not_member`.
  - Definite refusals: `full`, `started`, `unavailable` (missing and removed share `NOT_FOUND`), `forbidden` (organizer leaving, unconfirmed or banned account, missing profile, with the database's reason), `signed_out`.
  - `uncertain`: network or service failure, where the request may have committed. Both operations are idempotent, so the student is told that retrying is safe.
- **Freshness:** after any definite outcome the action calls `revalidatePath("/", "layout")`. The details page re-renders from committed rows in the same response, and discovery (and any other visited page) refetches on the next visit. An uncertain outcome doesn't refresh.
- **Message permission (D08):** `app_private.can_read_game_messages(game_id)` (current participant of an active game, including after the start) and `app_private.can_post_game_message(game_id)` (the same, before the start). Both read the caller's membership row on every call, so leaving revokes access in the same commit. Stage 11 keeps the `messages` table default-deny and exposes only the authenticated `list_game_messages` and `send_message` RPCs; removed messages are filtered from history and past participants may read but not post.
- **My Games data:** until Stage 8 adds its use case, the agreement tests derive My Games from the student's own `participations` rows (RLS: own rows only) joined to active games (RLS hides removed ones) with `starts_at` in the future. Hosted games are included because the organizer always has a membership row.

---

# Amendment — Stage 11 implementation, 2026-11-27

Records the participant game-room implementation for FR-10 and NFR-02/NFR-05/NFR-06/NFR-07/NFR-10. Source of truth: `app/supabase/migrations/20261127120000_game_room_messages.sql`, `app/src/application/messages.ts`, `app/src/data/message-repository.ts` and `app/src/features/messages/`.

- **Route and transport:** `/games/[id]/room` is a signed-in server-rendered page. It loads the same game-detail projection used by details, then calls `list_game_messages`. Sending, polling and older-page loading use authenticated Server Actions (`sendGameMessageAction`, `loadLatestMessagesAction` and `loadOlderMessagesAction`) rather than a separate API route. No Realtime subscription is enabled; the room polls persisted reads every four seconds, which remain authoritative. A browser-generated request UUID is reused when a failed send is retried.
- **RPCs:** `list_game_messages(p_game_id, p_before_created_at, p_before_id, p_limit)` returns the newest page (default 30, maximum 100; the app asks for 30) in chronological display order plus a stable `(created_at,id)` older cursor; removed messages are left out. `send_message(p_game_id,p_body,p_request_id)` trims and validates 1–2000 characters, derives the author from `auth.uid()`, locks the active game, checks membership/start time, and uses `(author_id,request_id)` for safe retries. Both are `security definer`, use an empty `search_path`, and are executable by `authenticated` only.
- **Authorization:** current participants can read active-game history; only current participants of future active games can post. The `messages` table remains default-deny to API roles, so students cannot bypass `send_message` with direct table writes. Visitors and nonparticipants receive no message bodies, leaving revokes access immediately, and removed games/messages remain hidden. Administrators do not gain message access unless they independently participate.
- **UI:** the room renders plain text only, supports empty history, older pagination, pending send, retryable errors, duplicate-id protection, bounded input and an `aria-live` message list. The details page links members to the room.

---

# Amendment — Stage 8 implementation, 2026-11-07

Records how My Games was implemented against the contracts above (FR-11, D03, D05, A03, A04, NFR-06, NFR-07). Source of truth: `app/supabase/migrations/20261107000100_my_games.sql`, `app/src/application/my-games.ts`, `app/src/data/my-games-repository.ts`, `app/src/domain/my-games-rules.ts`, `app/src/features/my-games/`.

- **Route:** `/my-games` (signed-in student). Instead of `GET /api/my-games`, the server-rendered page calls the `loadMyGames` use case directly ("server-rendered pages call the same services directly"), as `/games` does since Stage 6. No JSON route handler was added because nothing else consumes one yet. The URL holds the view and page: `/my-games?view=hosting&cursor=`. Upcoming (all hosted and joined games) has no `view` parameter; an unknown view shows Upcoming with a notice.
- **RPC:** `list_my_games(p_view text default 'upcoming', p_limit integer default 20, p_cursor_starts_at timestamptz, p_cursor_id uuid, p_direction text default 'next')` → `{ items, has_more, total, counts: { upcoming, hosting } }`. `security definer`, `search_path = ''`, executable by `authenticated` only (not `anon`, not `service_role`).
  - **Caller:** `app_private.require_eligible_student()`: visitors get `UNAUTHENTICATED`; unconfirmed, banned or profile-less accounts get `FORBIDDEN`, even with a still-valid token. There is **no user parameter**: the schedule is always `auth.uid()`'s.
  - **Rows:** the `UNION` of the caller's membership rows and the games they organize (D03: the organizer also has a membership row; `UNION` lists the game once). Only `status = 'active'` and `starts_at > now()` (same clock as `list_games` and `derive_status`), so started and removed games drop out the moment that is true. Nothing is stored twice; the schedule is derived on every call.
  - **Views:** `upcoming` = every row above; `hosting` = only the games the caller organizes.
  - **Card fields:** the `list_games` card (`id, title, sport, starts_at, location, skill_level, max_players, participant_count, spots_left, status (open|full), organizer {id, display_name, avatar_path}`) plus `is_organizer`. Counts are the live committed counts.
  - **Validation:** a view other than `upcoming`/`hosting`, a limit outside 1–50, half a cursor or an unknown direction are `VALIDATION` errors with field errors (`view`, `limit`, `cursor`).
  - **Order and paging:** discovery's: `(starts_at, id)` ascending, keyset pages in both directions, page size 20 (maximum 50). `total` counts the requested view and `counts` both views, from the same snapshot as the page.
- **Cursors:** the discovery cursor format (`v1.<n|p>.<base64url exact starts_at>.<id>.<fingerprint>`). The fingerprint is FNV-1a of `my-games:<view>`, so a cursor from one view (or from discovery) restarts the other at page 1 with a notice. The keyset logic is shared with discovery (`app/src/application/keyset.ts`).
- **Use case:** `loadMyGames(repo, view, cursor)` returns the page, or `signed_out` (`UNAUTHENTICATED`), `forbidden` (`FORBIDDEN`, with the database's reason) or `error` (anything else; retry link).
- **Freshness and identity:**
  - `createGameAction` and `updateGameAction` now call `revalidatePath("/", "layout")` after a committed save, as join/leave have since Stage 7. Every visited page (including My Games kept in the client router) refetches on the next visit; a failed or refused save doesn't revalidate.
  - The page renders per request (session cookie + `connection()`); the response is `Cache-Control: private` (checked in the browser tests). Only the "Checking your account…" shell is prerendered.
  - **Account changes end in a full page load.** With Cache Components, Next.js 16 keeps up to three visited pages per segment mounted but hidden (React Activity; there is no setting to turn this off). A client navigation after sign-out or sign-in therefore left the previous student's My Games in the tab's DOM (hidden, but readable with developer tools). This was found by the Stage 8 browser test and fixed in three places:
    - `signInAction` and `confirmEmailLinkAction` no longer `redirect()`. They return `{ ok: true, continueTo }` (`FormResult` gained the optional `continueTo`, always a `safeNextPath` result), and the form loads it with `window.location.assign` (`app/src/features/auth/continue.tsx`). Without JavaScript the form shows a "Continue" link instead.
    - Sign-out is `SignOutForm` (`app/src/features/auth/sign-out-form.tsx`). Before hydration it still posts to `signOutAction` (which redirects); once hydrated it calls `signOutNowAction` (the same work without the redirect) and then loads `/sign-in?signed_out=1` in full.
    - The sign-in page's "already signed in" branch renders the same Continue notice and full load instead of a server `redirect()`. That branch also renders right after the sign-in action, and a soft redirect would race the form's full load.
    - Safety net for any other path (and for a switch made in another tab, through the existing localStorage signal): `AuthSync` reloads the current URL in full when the account this document rendered for changes.
    - Only the first full load in a document counts (`app/src/lib/full-load.ts`), so the safety-net reload never overrides the page a form chose. The flag resets when the browser restores a page from its back/forward cache.
- **Supersedes** the Stage 7 note "My Games data: until Stage 8 adds its use case…": the agreement tests in `app/tests/db/participation.test.ts` now read My Games through `loadMyGames`.

# Amendment — Stage 9 quality pass, 2026-11-08

- **`update_game` start-time checks use the database clock after the lock** (migration `app/supabase/migrations/20261108000100_update_game_start_check.sql`). Both checks (the game hasn't started; the new start is in the future) now compare against `clock_timestamp()` read after `lock_active_game`, instead of `now()` (the transaction's start). An edit that began just before kickoff and waited for the game lock could otherwise commit after the start and move a started game back into the future. Same signature, grants, locking protocol, errors and result; `database.types.ts` is unchanged. Same fix as `join_game`/`leave_game` in Stage 7.
- No other contract changed. Game details (`/games/[id]`) reorders its blocks on small screens only (facts → availability/Join → description and players); the desktop layout is unchanged.

# Amendment — Stage 10 atmosphere removal, 2026-11-24

- Games no longer store or expose `atmosphere` (decision-log A13). The create/update payload, game DTOs, discovery cards, My Games cards, details page and URL filters omit it.
- Migration `app/supabase/migrations/20261123100000_remove_atmosphere.sql` drops the column and rewrites the functions that used it. `list_games` now takes 10 arguments (no `p_atmosphere`); grants are unchanged (`anon`, `authenticated`). `database.types.ts` was regenerated.


# Amendment — Stage 12 implementation, 2026-11-28

Records the reporting and moderation implementation for FR-12 and NFR-05/NFR-06/NFR-07/NFR-10.

- **RPCs:** `submit_report(target_type,target_id,reason)` derives the reporter from `auth.uid()`, validates active games or currently readable nonremoved messages, and returns only an acknowledgement id. `list_reports(status,limit)` and `resolve_report(report_id,action)` are administrator-only.
- **Privacy and lifecycle:** reports and retained target evidence remain default-deny to API roles. Resolution records status, actor and time. Remove locks the game row, soft-removes the game or message, and repeated identical resolution is unchanged; conflicting resolution returns `VERSION_CONFLICT`.
- **Routes/UI:** students report from active game details and participant message history. `/admin/reports` loads the protected pending queue and requires confirmation before dismissal or removal.
- **Visibility:** removed games are already excluded by discovery/My Games/details and lose room access; removed messages are excluded by the message RPC and are reportable only while visible.
