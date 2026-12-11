"""Draw the as-built design diagrams of the final package as SVG files in docs/diagrams/.

Run from the repository root:  python scripts/final-package/diagrams.py
Every name in these diagrams comes from the code (app/src), the migrations (app/supabase/migrations)
or the deployment runbook (docs/deployment-runbook.md). Change the diagram here when they change.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from svg import FILLS, GREEN, MUTED, Svg, sequence  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "docs" / "diagrams"


def container(s, x, y, w, h, title, fill):
    s.rect(x, y, w, h, fill=fill, stroke="#6b7280", rx=10, dash="7 4")
    s.text(x + 12, y + 20, title, size=13, weight="bold", fill=GREEN)


# 1. Deployment and context -------------------------------------------------------------------
def deployment():
    s = Svg(1180, 700, "Bronco Pickup: deployment and context (as built, December 2026)")
    container(s, 20, 55, 260, 425, "Students' devices", FILLS["browser"])
    s.lines(36, 100, ["Actors: visitor, student, organizer,", "administrator (a student with the role)"], size=12, fill=MUTED)
    s.node(40, 140, 220, 150, "Web browser", [
        "Chrome, Edge, Safari",
        "desktop and phone",
        "server-rendered pages",
        "+ small React client parts",
        "(forms, game-room polling)",
    ])
    container(s, 330, 55, 330, 425, "Vercel · Hobby plan", FILLS["vercel"])
    s.node(350, 95, 290, 120, "Edge network", [
        "HTTPS (Let's Encrypt certificate)",
        "https://broncopickup.me",
        "www → 307 to broncopickup.me",
        "static assets from the CDN",
    ])
    s.node(350, 260, 290, 190, "Functions · pdx1 (Portland)", [
        "Next.js 16 app on Node.js 24",
        "pages (Server Components)",
        "Server Actions (forms, join, messages)",
        "proxy.ts: session cookie refresh",
        "/api/health, /api/health/ready",
        "/api/avatars/<user>/<file>.webp",
        "env: 3 NEXT_PUBLIC_* values only",
    ])
    container(s, 710, 55, 450, 425, "Supabase · Free plan · us-west-2", FILLS["supabase"])
    s.node(730, 95, 410, 150, "Data API → PostgreSQL 17", [
        "8 tables with row-level security",
        "RPCs: create_game, join_game, list_games,",
        "send_message, submit_report, resolve_report …",
        "locks, checks and triggers keep the rules",
        "14 migrations (app/supabase/migrations)",
    ])
    s.node(730, 265, 410, 70, "Storage", ["private bucket avatars (512×512 WebP)"])
    s.node(730, 355, 410, 105, "Auth", [
        "email + password, cookie sessions (JWT)",
        "hook: only addresses ending in @cpp.edu",
        "custom SMTP for confirm and reset emails",
    ])
    # bottom row
    s.node(40, 540, 220, 70, "Student's inbox", ["@cpp.edu email"], fill=FILLS["browser"])
    s.node(330, 540, 150, 70, "GitHub", ["repo + Actions CI"], fill=FILLS["dev"])
    s.node(500, 540, 160, 70, "Developer PC", ["Supabase CLI"], fill=FILLS["dev"])
    s.node(710, 540, 200, 70, "Namecheap DNS", ["broncopickup.me"], fill=FILLS["external"])
    s.node(940, 540, 220, 70, "Resend · Free", ["no-reply@broncopickup.me"], fill=FILLS["external"])
    # runtime arrows
    s.line([(260, 170), (350, 155)])
    s.label(305, 150, "HTTPS")
    s.line([(495, 215), (495, 260)])
    s.line([(640, 300), (730, 170)])
    s.line([(640, 330), (730, 300)])
    s.line([(640, 360), (730, 400)])
    s.label(686, 265, "HTTPS: publishable key\n+ the student's session", anchor="middle")
    s.line([(1050, 460), (1050, 540)])
    s.label(1050, 500, "SMTP")
    s.line([(1050, 610), (1050, 650), (150, 650), (150, 610)])
    s.label(600, 655, "confirmation and password-reset emails")
    s.line([(150, 540), (150, 290)], dash="6 4")
    s.label(150, 420, "opens the link\n/auth/confirm")
    # setup arrows
    s.line([(405, 540), (405, 450)], dash="6 4")
    s.label(405, 500, "deploys main")
    s.line([(580, 540), (580, 505), (930, 505), (930, 480)], dash="6 4")
    s.label(845, 509, "supabase db push --remote")
    s.line([(760, 540), (650, 482)], dash="6 4")
    s.label(700, 530, "A, CNAME → Vercel", anchor="end")
    s.text(20, 690, "Solid: requests at run time.  Dashed: deployment, set-up or a person's action.  "
                    "The browser talks only to Vercel; the server talks to Supabase as the signed-in student.", size=11.5, fill=MUTED)
    return s


# 2. Architecture layers ------------------------------------------------------------------------
def architecture():
    s = Svg(1100, 720, "Bronco Pickup: architecture layers (app/src)")
    layers = [
        ("Browser", FILLS["browser"], "React client components: forms with pending states, join/leave control, game room (polls every 4 s), report dialog, admin review dialog"),
        ("Presentation · src/app, src/components, src/features", "#ffffff", "Routes and layouts (/games, /games/[id], /games/[id]/room, /my-games, /profile, /admin/reports, account pages); Server Actions; route handlers /api/health*, /api/avatars"),
        ("Server composition · src/server, src/proxy.ts, src/config", "#ffffff", "getViewer() / requireSignedIn(): who is asking, validated with Supabase Auth on every request; proxy refreshes cookies; environment checks"),
        ("Application · src/application", "#ffffff", "Use cases (createGame, changeParticipation, discoverGames, loadMyGames, register …), DTOs, repository ports (interfaces), AppError and the error codes"),
        ("Data adapters · src/data", "#ffffff", "Supabase clients (cookie session, publishable key), repositories that call RPCs, zod parsing of RPC rows, error mapping, generated database types"),
        ("Database · Supabase (PostgreSQL, Auth, Storage)", FILLS["supabase"], "Row-level security on every table, security-definer RPCs with row locks, checks and triggers, the @cpp.edu sign-up hook, the private avatars bucket"),
    ]
    y = 60
    for i, (name, fill, desc) in enumerate(layers):
        s.rect(40, y, 760, 82, fill=fill)
        s.text(56, y + 26, name, size=14, weight="bold", fill=GREEN)
        words, row, rows = desc.split(" "), "", []
        for w in words:
            if len(row) + len(w) > 100:
                rows.append(row)
                row = w
            else:
                row = (row + " " + w).strip()
        rows.append(row)
        s.lines(56, y + 48, rows, size=12)
        if i < len(layers) - 1:
            s.line([(420, y + 82), (420, y + 104)])
        y += 104
    s.label(470, 168, "same-origin POST (Server Action) / GET page", anchor="start")
    s.label(470, 584, "RPC over HTTPS as the student", anchor="start")
    # domain side box
    s.rect(840, 164, 230, 392, fill=FILLS["domain"])
    s.text(955, 190, "Domain · src/domain", size=14, anchor="middle", weight="bold", fill=GREEN)
    s.lines(856, 216, [
        "pure rules, no React, Next.js",
        "or Supabase imports:",
        "vocabulary (sports, locations,",
        "  skill levels)",
        "game-rules, campus-local-time",
        "discovery-rules, my-games-rules",
        "auth-rules (exactly @cpp.edu)",
        "profile-rules, avatar-rules",
        "game-status (open/full/past)",
        "",
        "imported by presentation,",
        "application and data",
    ], size=12)
    for yy in (205, 413, 517):
        s.line([(800, yy), (840, yy)], dash="5 4", head="open")
    s.lines(40, 690, [
        "Rules (app/README.md): pages call application services; the domain stays framework-free; only src/data talks to Supabase;",
        "the secret key is never used for student requests; the database re-checks every write, so the browser is never trusted.",
    ], size=12, fill=MUTED)
    return s


# 3. Components -----------------------------------------------------------------------------------
def components():
    rows = [
        ("Accounts (FR-01)", "features/auth: register, sign-in, reset forms", "application/auth.ts", "AuthGateway → data/auth-gateway.ts",
         "Supabase Auth; hook_before_user_created; ensure_profile()"),
        ("Profiles and avatars (FR-02)", "features/profile; /api/avatars", "application/profile.ts", "ProfileRepository, AvatarProcessor (sharp)",
         "profiles (RLS); Storage bucket avatars"),
        ("Game management (FR-05–07)", "features/games: game form, details page", "application/games.ts", "GameRepository → data/game-repository.ts",
         "create_game, update_game, get_game"),
        ("Discovery (FR-03, FR-04)", "features/discovery: filters, results", "application/discovery.ts", "DiscoveryRepository",
         "list_games"),
        ("Participation (FR-08, FR-09)", "features/participation: join/leave control", "application/participation.ts", "ParticipationRepository",
         "join_game, leave_game (row lock)"),
        ("My Games (FR-11)", "features/my-games", "application/my-games.ts", "MyGamesRepository",
         "list_my_games"),
        ("Game room (FR-10)", "features/messages: message room", "application/messages.ts", "MessageRepository",
         "list_game_messages, send_message"),
        ("Moderation (FR-12)", "features/moderation: report dialog, queue", "application/moderation.ts", "ModerationRepository",
         "submit_report, list_reports, resolve_report"),
        ("Health", "app/api/health, app/api/health/ready", "(route handler)", "HealthProbe → data/health.ts",
         "health_check()"),
    ]
    rh, top = 70, 150
    s = Svg(1180, top + len(rows) * rh + 70, "Bronco Pickup: components (one per feature)")
    container(s, 20, 50, 770, top - 60 + len(rows) * rh, "Next.js app (Vercel)", FILLS["vercel"])
    container(s, 830, 50, 330, top - 60 + len(rows) * rh, "Supabase", FILLS["supabase"])
    s.text(40, 98, "Shared by every component: src/server/session.ts (getViewer, requireSignedIn) · proxy.ts · AppError ·", size=12, fill=MUTED)
    s.text(40, 115, "components/ui (button, field, dialog, avatar) · components/layout (app shell, navigation, auth sync)", size=12, fill=MUTED)
    for i, (name, ui, app, port, db) in enumerate(rows):
        y = top + i * rh
        s.rect(40, y, 730, rh - 12, fill="#ffffff")
        s.text(52, y + 22, "«component»", size=10.5, fill=MUTED, italic=True)
        s.text(52, y + 40, name, size=13, weight="bold", fill=GREEN)
        s.lines(290, y + 22, ["UI: " + ui, "use case: " + app, "port → adapter: " + port], size=11.5)
        s.rect(850, y, 290, rh - 12, fill="#ffffff")
        s.text(862, y + 24, "«database»", size=10.5, fill=MUTED, italic=True)
        words = db
        if len(words) > 38:
            cut = max(words.rfind(",", 0, 40), words.rfind(";", 0, 40))
            s.lines(862, y + 39, [words[: cut + 1], words[cut + 2:]], size=11.5, gap=14)
        else:
            s.text(862, y + 42, words, size=11.5)
        s.line([(770, y + 29), (850, y + 29)])
    s.text(20, top + len(rows) * rh + 45,
           "Each row: browser UI and page → Server Action or page → use case (application) → port (interface) → adapter (src/data) → database function.",
           size=12, fill=MUTED)
    return s


# 4. ER diagram -----------------------------------------------------------------------------------
def er():
    s = Svg(1250, 960, "Bronco Pickup: database entities and relationships (14 migrations)")
    PK, FK, PF = "PK", "FK", "PK FK"
    s.entity(20, 60, 260, "auth.users", [(PK, "id", "uuid"), ("", "email", "text"), ("", "email_confirmed_at", "time")],
             note="owned by Supabase Auth")
    h_prof = s.entity(340, 60, 320, "profiles", [
        (PF, "id → auth.users", "uuid"), ("", "display_name", "1–80"), ("", "avatar_path", "null | own file"),
        ("", "bio", "≤ 500"), ("", "preferred_sports", "text[]"), ("", "skill_levels", "jsonb"),
        ("", "role", "student | administrator"), ("", "created_at, updated_at", "timestamptz")])
    s.entity(730, 60, 220, "storage.objects", [("", "bucket", "'avatars'"), ("", "name", "")],
             note="name <user id>/<uuid>.webp, 512×512, ≤ 2 MiB")
    h_sp = s.entity(1000, 60, 220, "sports", [(PK, "id", "text"), ("", "name", "unique"), ("", "sort_order", "smallint")])
    h_loc = s.entity(1000, 200, 220, "locations", [(PK, "id", "text"), ("", "name", "unique"), ("", "sort_order", "smallint")])
    s.entity(1000, 340, 220, "location_sports", [(PF, "location_id", "text"), (PF, "sport_id", "text")])
    h_games = s.entity(610, 340, 340, "games", [
        (PK, "id", "uuid"), (FK, "organizer_id → profiles", "uuid"), ("", "title", "1–120"),
        (FK, "sport_id → sports", "text"), ("", "description", "1–2000"), ("", "starts_at", "timestamptz"),
        (FK, "location_id → locations", "text"), ("", "skill_level", "4 values"), ("", "max_players", "2–30"),
        ("", "status", "active | removed"), ("", "create_request_id, _hash", "retry key"),
        ("", "created_at, updated_at", "timestamptz"), ("", "removed_at", "timestamptz"), (FK, "removed_by → profiles", "uuid")])
    h_part = s.entity(330, 340, 220, "participations", [(PF, "game_id", "uuid"), (PF, "user_id", "uuid"), ("", "joined_at", "timestamptz")])
    h_msg = s.entity(300, 520, 250, "messages", [
        (PK, "id", "uuid"), (FK, "game_id", "uuid"), (FK, "author_id → profiles", "uuid"), ("", "body", "1–2000"),
        ("", "request_id", "uuid"), ("", "created_at", "timestamptz"), ("", "removed_at", "timestamptz"),
        (FK, "removed_by → profiles", "uuid")])
    h_rep = s.entity(610, 700, 340, "reports", [
        (PK, "id", "uuid"), (FK, "reporter_id → profiles", "uuid"), (FK, "game_id (or)", "uuid | null"),
        (FK, "message_id (exactly one)", "uuid | null"), ("", "reason", "1–1000"),
        ("", "status", "pending | dismissed | removed"), ("", "created_at, resolved_at", "time"),
        (FK, "resolved_by → profiles", "uuid")])

    def rel(pts, a, b, la, lb, name=None, at=None):
        s.line(pts, head=None)
        s.label(la[0], la[1], a, size=11.5, fill="#111827")
        s.label(lb[0], lb[1], b, size=11.5, fill="#111827")
        if name:
            s.label(at[0], at[1], name, size=10.5)

    pb = 60 + h_prof  # bottom of profiles
    rel([(280, 100), (340, 100)], "1", "1", (292, 94), (328, 94))
    rel([(660, 110), (730, 110)], "0..1", "1", (680, 104), (720, 104), "avatar_path", (695, 128))
    rel([(1220, 95), (1238, 95), (1238, 375), (1220, 375)], "1", "0..*", (1230, 89), (1232, 395))
    rel([(1110, 200 + h_loc), (1110, 340)], "1", "0..*", (1122, 200 + h_loc + 14), (1127, 334))
    rel([(1000, 385), (950, 385)], "1", "0..*", (988, 379), (962, 379), "offers", (975, 403))
    rel([(600, pb), (600, 305), (780, 305), (780, 340)], "1", "0..*", (612, pb + 14), (796, 334), "organizes", (690, 309))
    rel([(440, pb), (440, 340)], "1", "0..*", (450, pb + 14), (456, 334), "joins", (440, 305))
    rel([(610, 380), (550, 380)], "1", "0..*", (598, 374), (564, 374))
    rel([(610, 580), (550, 580)], "1", "0..*", (598, 574), (564, 574), "room", (580, 598))
    rel([(340, pb - 12), (290, pb - 12), (290, 620), (300, 620)], "1", "0..*", (325, pb - 18), (300, 638), "writes", (290, 470))
    rel([(780, 340 + h_games), (780, 700)], "0..1", "0..*", (797, 340 + h_games + 14), (797, 694))
    rel([(425, 520 + h_msg), (425, 760), (610, 760)], "0..1", "0..*", (442, 520 + h_msg + 14), (596, 754))
    s.lines(20, 890, [
        "PK primary key · FK foreign key. Every table has row-level security; messages and reports are closed to direct API access and change only through RPCs.",
        "Participations never exceed games.max_players (checked under the game's row lock). A game's sport must be offered at its location (composite foreign key",
        "to location_sports). Removal is soft (status, removed_at), so reports keep their evidence. The organizer also has a participations row (counts as a player).",
        "A report points at exactly one game or one message (check constraint); a student can report each target once.",
    ], size=12, fill=MUTED)
    return s


# 5. Types and hierarchy --------------------------------------------------------------------------
def types():
    s = Svg(1180, 820, "Bronco Pickup: type hierarchy and relationships (TypeScript, app/src)")
    s.text(20, 52, "The code uses modules, functions and TypeScript types, not class hierarchies. AppError is the only class. "
                   "Arrows show how the types build on each other.", size=12.5, fill=MUTED)
    # errors
    s.node(40, 80, 220, 66, "Error", ["(JavaScript built-in)"], fill="#ffffff", header=False)
    s.node(40, 200, 220, 120, "AppError", ["code: ErrorCode", "fieldErrors?: FieldErrors", "get status(): number"],
           stereo="«class» application/errors.ts")
    s.line([(150, 200), (150, 146)], head="triangle")
    s.label(195, 178, "extends", size=11)
    s.node(40, 360, 220, 130, "ErrorCode", ["VALIDATION · UNAUTHENTICATED", "FORBIDDEN · NOT_FOUND · FULL", "STARTED · VERSION_CONFLICT", "… (11 codes → HTTP status)"],
           stereo="«type»")
    s.line([(150, 320), (150, 360)], head="open")
    # game shapes
    s.node(330, 80, 250, 150, "GameSummary", ["id, title, sport, startsAt", "location, skillLevel", "participantCount, maxPlayers",
                                              "status: DisplayGameStatus", "organizerName: string | null"], stereo="«interface» application/dto.ts")
    s.node(330, 290, 250, 96, "DiscoveryCard", ["status: open | full", "spotsLeft: number"], stereo="«type» = GameSummary & {…}")
    s.node(330, 440, 250, 82, "MyGameCard", ["isOrganizer: boolean"], stereo="«type» = DiscoveryCard & {…}")
    s.line([(455, 290), (455, 230)], head="triangle")
    s.line([(455, 440), (455, 386)], head="triangle")
    s.label(505, 264, "intersection", size=11)
    s.label(505, 418, "intersection", size=11)
    s.node(640, 80, 260, 200, "GameDetail", ["id, title, sport, description", "startsAt, location, skillLevel", "maxPlayers, participantCount",
                                             "spotsLeft, status", "isUpdated, version", "viewer: {isOrganizer, isMember} | null",
                                             "organizer: PersonRef | null", "participants: PersonRef[] | null"], stereo="«interface»")
    s.node(640, 360, 260, 96, "PersonRef", ["id, displayName", "avatarPath: string | null"], stereo="«interface»")
    s.line([(770, 280), (770, 360)], head="open", tail="diamond")
    s.label(835, 318, "organizer,\nparticipants 0..*", size=11)
    # viewer union
    s.node(950, 80, 210, 150, "Viewer", ["visitor", "| student {userId, email,", "     profile}", "| profile_missing {userId,", "     email}"],
           stereo="«union» application/auth.ts")
    s.node(950, 270, 210, 82, "SignedInViewer", ["Exclude<Viewer, visitor>"], stereo="«type» server/session.ts")
    s.line([(1055, 270), (1055, 230)], head="triangle")
    s.node(950, 390, 210, 96, "OwnProfileSummary", ["displayName, avatarPath", "role"], stereo="«interface» Viewer.profile")
    s.line([(1160, 160), (1172, 160), (1172, 438), (1160, 438)], head="open", tail="diamond")
    # bottom row
    s.node(40, 560, 270, 190, "ParticipationOutcome", ["ok: true, kind: joined | already_joined", "          | left | not_member,",
                                                       "          result: ParticipationResult", "| ok: false, kind: full | started",
                                                       "  | unavailable | forbidden", "  | signed_out | uncertain"],
           stereo="«union» application/participation.ts")
    s.node(340, 560, 250, 118, "ParticipationResult", ["gameId, isMember, changed", "participantCount, maxPlayers", "spotsLeft, status"],
           stereo="«interface»")
    s.line([(310, 620), (340, 620)], head="open", tail="diamond")
    s.node(640, 520, 260, 130, "GameMessage", ["id, gameId, body, createdAt", "author: MessageAuthor", "(MessagePage: items,", " nextCursor)"],
           stereo="«interface» application/messages.ts")
    s.node(640, 670, 260, 114, "ModerationReport", ["id, targetType, targetId, reason", "status: pending | dismissed | removed", "game or message evidence"],
           stereo="«interface» application/moderation.ts")
    s.node(950, 540, 210, 82, "SortKey", ["startsAt, id"], stereo="«interface» domain/discovery-rules")
    s.node(950, 680, 210, 96, "DiscoveryCursor", ["direction, fingerprint", "(+ SortKey)"], stereo="«interface» extends SortKey")
    s.line([(1055, 680), (1055, 622)], head="triangle")
    s.text(20, 808, "Legend: hollow triangle = extends / builds on; diamond + arrow = contains (composition); open arrow = uses.", size=11.5, fill=MUTED)
    return s


# 6. Ports and adapters (class relationship diagram) ---------------------------------------------
def ports():
    cols = [
        ("AuthGateway", ["getUser(), signUp(), signIn()", "signOut(), verifyEmailLink()", "requestPasswordReset()", "ensureProfile() … (11)"],
         "resolveViewer, register,\nsignIn (application/auth.ts)", "createAuthGateway()\ndata/auth-gateway.ts"),
        ("ProfileRepository", ["getOwnProfile()", "updateOwnProfile()", "setAvatarPath()", "put/list/removeAvatarObjects()"],
         "saveProfile, replaceAvatar,\nremoveAvatar (profile.ts)", "createProfileRepository()\ndata/profile-repository.ts"),
        ("AvatarProcessor", ["toAvatarWebp(bytes)"],
         "replaceAvatar\n(application/profile.ts)", "createAvatarProcessor()\ndata/avatar-image.ts (sharp)"),
        ("GameRepository", ["getGame(id)", "createGame(input, requestId)", "updateGame(id, input,", "  expectedVersion)"],
         "createGame, updateGame,\nloadGameForEdit (games.ts)", "createGameRepository()\ndata/game-repository.ts"),
        ("DiscoveryRepository", ["listGames(filters, page)", "→ GameListPage"],
         "discoverGames\n(application/discovery.ts)", "createDiscoveryRepository()\ndata/discovery-repository.ts"),
        ("ParticipationRepository", ["joinGame(gameId)", "leaveGame(gameId)", "→ ParticipationResult"],
         "changeParticipation\n(participation.ts)", "createParticipationRepository()\ndata/game-repository.ts"),
        ("MyGamesRepository", ["listMyGames(view, page)", "→ MyGamesListPage"],
         "loadMyGames\n(application/my-games.ts)", "createMyGamesRepository()\ndata/my-games-repository.ts"),
        ("MessageRepository", ["listMessages(gameId, cursor)", "sendMessage(gameId, body,", "  requestId)"],
         "sendGameMessageAction,\nloadLatestMessagesAction", "createMessageRepository()\ndata/message-repository.ts"),
        ("ModerationRepository", ["submitReport(type, id, reason)", "listReports(status)", "resolveReport(id, action)"],
         "submitReportAction,\nresolveReportAction", "createModerationRepository()\ndata/moderation-repository.ts"),
        ("HealthProbe", ["checkDatabase()", "→ ok | unreachable"],
         "GET /api/health/ready", "createHealthProbe()\ndata/health.ts"),
    ]
    W, cw, gap = 1220, 228, 10
    s = Svg(W, 850, "Bronco Pickup: ports and adapters (class relationship diagram)")
    s.text(20, 52, "Use cases depend on interfaces (ports) in src/application; factory functions in src/data return objects that implement them "
                   "with a Supabase client.", size=12.5, fill=MUTED)
    for i, (port, methods, caller, adapter) in enumerate(cols):
        band, c = divmod(i, 5)
        x = 20 + c * (cw + gap) + 4
        y0 = 80 + band * 360
        cr = caller.split("\n")
        s.rect(x, y0, cw - 8, 44, fill=FILLS["browser"])
        s.lines(x + (cw - 8) / 2, y0 + 18, cr, size=11.5, anchor="middle")
        s.node(x, y0 + 84, cw - 8, 62 + 16 * len(methods), port, methods, stereo="«interface»", size=11.5)
        s.line([(x + (cw - 8) / 2, y0 + 44), (x + (cw - 8) / 2, y0 + 84)], dash="6 4", head="open")
        s.label(x + (cw - 8) / 2 + 22, y0 + 68, "uses", size=10.5)
        py = y0 + 84 + 62 + 16 * len(methods)
        ay = y0 + 280
        ar = adapter.split("\n")
        s.rect(x, ay, cw - 8, 44, fill=FILLS["supabase"])
        s.text(x + (cw - 8) / 2, ay + 18, ar[0], size=11.5, anchor="middle", weight="bold")
        s.text(x + (cw - 8) / 2, ay + 34, ar[1], size=10.5, anchor="middle", fill=MUTED)
        s.line([(x + (cw - 8) / 2, ay), (x + (cw - 8) / 2, py)], dash="6 4", head="triangle")
        s.label(x + (cw - 8) / 2 + 34, (ay + py) / 2 + 4, "implements", size=10.5)
    s.lines(20, 815, [
        "Every adapter takes a DataClient (SupabaseClient<Database>, data/client.ts) made by createServerDataClient() with the caller's cookie session,",
        "so the database (row-level security and RPCs) decides what each student may do; a port has no user-id parameter that could name someone else.",
    ], size=12, fill=MUTED)
    return s


# 7–10. Sequence diagrams ------------------------------------------------------------------------
def seq_join():
    P = [("b", "Student B", "browser"), ("c", "Student C", "browser"), ("srv", "Next.js server", "joinGameAction · changeParticipation"),
         ("db", "PostgreSQL", "join_game (Supabase RPC)")]
    E = [
        ("note", "b", "c", "One spot left: 3 of 4 players (the organizer counts)."),
        ("frame", "par", "B and C press Join at the same moment", "b", "db"),
        ("msg", "b", "srv", "joinGameAction(gameId)\nServer Action, same-origin POST"),
        ("msg", "c", "srv", "joinGameAction(gameId)"),
        ("self", "srv", "getViewer(): session checked\nwith Supabase Auth"),
        ("msg", "srv", "db", "join_game(gameId) as B"),
        ("msg", "srv", "db", "join_game(gameId) as C"),
        ("end",),
        ("self", "db", "B's call: lock_active_game\n(SELECT … FOR UPDATE)"),
        ("note", "db", "db", "C's call waits for the same row lock"),
        ("self", "db", "not started (clock_timestamp)\ncount 3 < 4 → insert B; commit"),
        ("reply", "db", "srv", "{is_member, changed, spots_left: 0, status: full}"),
        ("reply", "srv", "b", "joined; revalidatePath('/')\npage re-reads roster: 4 of 4"),
        ("self", "db", "C's call gets the lock:\ncount 4 ≥ 4 → raise FULL"),
        ("reply", "db", "srv", "error P0001 FULL"),
        ("self", "srv", "toAppError → outcome 'full'"),
        ("reply", "srv", "c", "\"This game is full.\" (nothing saved)"),
    ]
    return sequence("Sequence: two students join the last spot (FR-08, FR-09, NFR-07)", P, E,
                    subtitle="Tested with 20 (and 25) simultaneous joins: exactly one succeeds (tests/db/concurrency.test.ts, participation.test.ts).")


def seq_message():
    P = [("org", "Organizer", "browser · MessageRoom"), ("pl", "Player", "browser · MessageRoom"),
         ("srv", "Next.js server", "Server Actions"), ("db", "PostgreSQL", "message RPCs")]
    E = [
        ("self", "org", "new requestId (UUID)\nfor this message"),
        ("msg", "org", "srv", "sendGameMessageAction(gameId, body, requestId)"),
        ("self", "srv", "getViewer(); normalizeMessageBody\n(trim, 1–2000 characters)"),
        ("msg", "srv", "db", "send_message(game, body, request_id)"),
        ("self", "db", "author = auth.uid(); lock game;\nactive, not started, a participant?"),
        ("self", "db", "insert, or return the existing row\nfor the same (author, request_id)"),
        ("reply", "db", "srv", "saved message"),
        ("reply", "srv", "org", "{ok, message}: shown in the list"),
        ("frame", "loop", "every 4 seconds while the room is open", "pl", "db"),
        ("msg", "pl", "srv", "loadLatestMessagesAction(gameId)"),
        ("msg", "srv", "db", "list_game_messages(game)"),
        ("self", "db", "current participant? newest 30,\nremoved messages left out"),
        ("reply", "db", "srv", "page of messages"),
        ("reply", "srv", "pl", "new message appears (plain text)"),
        ("end",),
        ("frame", "alt", "the send's response was lost", "org", "db"),
        ("msg", "org", "srv", "retry with the same requestId"),
        ("msg", "srv", "db", "send_message(…, same request_id)"),
        ("reply", "db", "org", "the existing message: no duplicate"),
        ("end",),
    ]
    return sequence("Sequence: send a game-room message (FR-10)", P, E,
                    subtitle="Nonparticipants and players who left get no messages; the messages table can't be read or written directly.")


def seq_report():
    P = [("st", "Student", "browser"), ("ad", "Administrator", "browser · /admin/reports"),
         ("srv", "Next.js server", "Server Actions, pages"), ("db", "PostgreSQL", "moderation RPCs")]
    E = [
        ("msg", "st", "srv", "submitReportAction('message', id, reason)"),
        ("self", "srv", "getViewer(); normalizeReportReason\n(1–1000 characters)"),
        ("msg", "srv", "db", "submit_report(message, id, reason)"),
        ("self", "db", "reporter = auth.uid(); can the student\nread this message, not removed?"),
        ("self", "db", "insert report (pending), or return\nthe existing one for this pair"),
        ("reply", "db", "srv", "{id} only"),
        ("reply", "srv", "st", "\"Report sent\""),
        ("msg", "ad", "srv", "GET /admin/reports"),
        ("self", "srv", "requireSignedIn; role = administrator\n(from the profiles row)"),
        ("msg", "srv", "db", "list_reports('pending')"),
        ("reply", "db", "ad", "queue with the message text as evidence"),
        ("msg", "ad", "srv", "Remove → confirm → resolveReportAction(id, 'remove')"),
        ("msg", "srv", "db", "resolve_report(id, 'remove')"),
        ("self", "db", "administrator? lock the report, then its game;\nset message removed_at, removed_by;\nreport removed, resolved_at, resolved_by"),
        ("reply", "db", "srv", "{status: removed}"),
        ("reply", "srv", "ad", "revalidatePath; queue updated"),
        ("note", "st", "srv", "Next 4-second poll in every open room: list_game_messages\nleaves the removed message out, so it disappears without a reload."),
    ]
    return sequence("Sequence: report a message, administrator removes it (FR-12)", P, E,
                    subtitle="A repeated identical resolution returns 'unchanged'; the opposite action on a resolved report returns VERSION_CONFLICT.")


def seq_register():
    P = [("v", "Visitor", "browser"), ("srv", "Next.js server", "auth Server Actions"), ("auth", "Supabase Auth", "+ database hook"),
         ("mail", "Resend", "SMTP")]
    E = [
        ("msg", "v", "srv", "registerAction(email, password, name)"),
        ("self", "srv", "domain rules: email ends exactly\nin @cpp.edu; password 8–72"),
        ("msg", "srv", "auth", "signUp(email, password,\nredirect to /auth/confirm)"),
        ("self", "auth", "hook_before_user_created and a\ntrigger refuse other domains"),
        ("self", "auth", "trigger bronco_bootstrap_profile\ncreates the profiles row"),
        ("msg", "auth", "mail", "confirmation email"),
        ("reply", "srv", "v", "\"Check your email\" (same answer if the address exists)"),
        ("note", "v", "mail", "The student opens the link in the @cpp.edu inbox."),
        ("msg", "v", "srv", "GET /auth/confirm?token_hash=… (changes nothing)"),
        ("reply", "srv", "v", "page with a Confirm button"),
        ("msg", "v", "srv", "confirmEmailLinkAction(token_hash)"),
        ("msg", "srv", "auth", "verify the one-time token"),
        ("reply", "auth", "srv", "session"),
        ("reply", "srv", "v", "session cookie; full page load to /games"),
    ]
    return sequence("Sequence: register and confirm a @cpp.edu account (FR-01)", P, E,
                    subtitle="The button step stops mail scanners that pre-open links from using up the token (contracts, Stage 3).")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    made = {
        "deployment.svg": deployment(),
        "architecture-layers.svg": architecture(),
        "components.svg": components(),
        "er-diagram.svg": er(),
        "type-hierarchy.svg": types(),
        "ports-and-adapters.svg": ports(),
        "sequence-join-last-spot.svg": seq_join(),
        "sequence-send-message.svg": seq_message(),
        "sequence-report-and-moderate.svg": seq_report(),
        "sequence-register-and-confirm.svg": seq_register(),
    }
    for name, svg in made.items():
        (OUT / name).write_text(svg.render(), encoding="utf-8")
        print("wrote", (OUT / name).relative_to(OUT.parents[1]))


if __name__ == "__main__":
    main()
