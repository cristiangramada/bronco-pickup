import { beforeAll, describe, expect, it } from "vitest";
import { createDataClient } from "@/data/client";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { anon, codeOf, createStudent, env, gameInput, newRequestId, privileged, rawPayload, type Student } from "./helpers";

/**
 * NFR-06 authorization: visitors (V), organizer (A), students (B, C), administrator (D).
 * Every assertion uses the actor's own real session or the publishable key.
 */

let a: Student;
let b: Student;
let c: Student;
let gameId: string;

beforeAll(async () => {
  [a, b, c] = await Promise.all([
    createStudent("sec-a", { displayName: "Organizer A" }),
    createStudent("sec-b", { displayName: "Student B" }),
    createStudent("sec-c", { displayName: "Student C" }),
  ]);
  const game = await createGameRepository(a.db).createGame(gameInput({ title: "Security fixture", maxPlayers: 4 }), newRequestId());
  gameId = game.id;
  await createParticipationRepository(b.db).joinGame(gameId);
});

describe("visitors (A03: counts only)", () => {
  it("get_game returns counts but no organizer, roster or viewer data", async () => {
    const detail = await createGameRepository(anon()).getGame(gameId);
    expect(detail.participantCount).toBe(2);
    expect(detail.spotsLeft).toBe(2);
    expect(detail.status).toBe("open");
    expect(detail.organizer).toBeNull();
    expect(detail.participants).toBeNull();
    expect(detail.viewer).toBeNull();
    const raw = await anon().rpc("get_game", { p_game_id: gameId });
    expect(JSON.stringify(raw.data)).not.toMatch(/Organizer A|Student B|display_name|avatar/);
    expect(JSON.stringify(raw.data)).not.toContain(a.id);
  });

  it("can read public game columns but not organizer_id or request identity", async () => {
    const ok = await anon().from("games").select("id, title, sport_id, starts_at, max_players").eq("id", gameId);
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
    for (const column of ["organizer_id", "create_request_id", "create_request_hash", "removed_by", "*"]) {
      const res = await anon().from("games").select(column).eq("id", gameId);
      expect(res.error?.code, column).toBe("42501");
    }
  });

  it("cannot read memberships, profiles, messages or reports", async () => {
    for (const table of ["participations", "profiles", "messages", "reports"] as const) {
      const res = await anon().from(table).select("*").limit(1);
      expect(res.error?.code, table).toBe("42501");
    }
  });

  it("cannot call any write RPC", async () => {
    const db = anon();
    const calls = [
      db.rpc("create_game", { p_input: rawPayload(), p_request_id: newRequestId() }),
      db.rpc("update_game", { p_game_id: gameId, p_input: rawPayload(), p_expected_updated_at: new Date().toISOString() }),
      db.rpc("join_game", { p_game_id: gameId }),
      db.rpc("leave_game", { p_game_id: gameId }),
    ];
    for (const res of await Promise.all(calls)) {
      expect(res.error?.code).toBe("42501");
      expect(res.status).toBe(401);
    }
    await expect(createParticipationRepository(anon()).joinGame(gameId)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("cannot write tables directly", async () => {
    const db = anon();
    expect((await db.from("games").insert({ title: "x" } as never)).error?.code).toBe("42501");
    expect((await db.from("participations").insert({ game_id: gameId, user_id: b.id })).error?.code).toBe("42501");
    expect((await db.from("games").update({ title: "x" }).eq("id", gameId).select()).error?.code).toBe("42501");
  });
});

describe("signed-in students", () => {
  it("see organizer and roster with the limited projection only", async () => {
    const detail = await createGameRepository(c.db).getGame(gameId);
    expect(detail.organizer).toEqual({ id: a.id, displayName: "Organizer A", avatarPath: null });
    expect(detail.participants?.map((p) => [p.displayName, p.isOrganizer])).toEqual([
      ["Organizer A", true],
      ["Student B", false],
    ]);
    expect(detail.viewer).toEqual({ isOrganizer: false, isMember: false });
    const raw = await c.db.rpc("get_game", { p_game_id: gameId });
    expect(JSON.stringify(raw.data)).not.toMatch(/email|role|bio|skill_levels|preferred_sports/);
  });

  it("read only their own membership rows", async () => {
    const own = await b.db.from("participations").select("game_id, user_id");
    expect(own.error).toBeNull();
    expect(own.data?.every((r) => r.user_id === b.id)).toBe(true);
    const others = await c.db.from("participations").select("*").eq("game_id", gameId);
    expect(others.data).toEqual([]);
  });

  it("cannot insert, update or delete memberships directly (bypass attempts)", async () => {
    const ins = await c.db.from("participations").insert({ game_id: gameId, user_id: c.id });
    expect(ins.error?.code).toBe("42501");
    const insOther = await c.db.from("participations").insert({ game_id: gameId, user_id: b.id });
    expect(insOther.error?.code).toBe("42501");
    const del = await b.db.from("participations").delete().eq("game_id", gameId).select();
    expect(del.error?.code).toBe("42501");
    const upd = await b.db.from("participations").update({ joined_at: "2000-01-01T00:00:00Z" }).eq("game_id", gameId).select();
    expect(upd.error?.code).toBe("42501");
    expect(await privileged.participantCount(gameId)).toBe(2);
  });

  it("cannot insert or update games directly, even the organizer", async () => {
    const ins = await c.db.from("games").insert({
      organizer_id: c.id, title: "Direct", sport_id: "basketball", description: "x", starts_at: new Date(Date.now() + 864e5).toISOString(),
      location_id: "bric", skill_level: "beginner", max_players: 99, create_request_id: newRequestId(), create_request_hash: "x",
    });
    expect(ins.error?.code).toBe("42501");
    const upd = await a.db.from("games").update({ max_players: 30 }).eq("id", gameId).select();
    expect(upd.error?.code).toBe("42501");
    const del = await a.db.from("games").delete().eq("id", gameId).select();
    expect(del.error?.code).toBe("42501");
  });

  it("participants can read/write messages; nonparticipants and reports stay protected", async () => {
    const memberRead = await b.db.from("messages").select("id, body").eq("game_id", gameId);
    expect(memberRead.error).toBeNull();
    const msg = await b.db.from("messages").insert({ game_id: gameId, author_id: b.id, body: "hi", request_id: newRequestId() }).select("id");
    expect(msg.error).toBeNull();
    const nonmemberRead = await c.db.from("messages").select("id, body").eq("game_id", gameId);
    expect(nonmemberRead.error).toBeNull();
    expect(nonmemberRead.data).toEqual([]);
    const nonmemberWrite = await c.db.from("messages").insert({ game_id: gameId, author_id: c.id, body: "no", request_id: newRequestId() });
    expect(nonmemberWrite.error?.code).toBe("42501");
    const rep = await b.db.from("reports").insert({ reporter_id: b.id, game_id: gameId, reason: "spam" });
    expect(rep.error?.code).toBe("42501");
  });

  it("a non-organizer cannot edit someone else's game", async () => {
    const detail = await createGameRepository(b.db).getGame(gameId);
    const res = await b.db.rpc("update_game", { p_game_id: gameId, p_input: rawPayload({ title: "Hijacked" }), p_expected_updated_at: detail.version });
    expect(codeOf(res.error)).toBe("FORBIDDEN");
    const { rows } = await privileged.query("select title from public.games where id = $1", [gameId]);
    expect(rows[0].title).toBe("Security fixture");
  });

  it("an administrator gains no game-edit privilege from the role", async () => {
    const d = await createStudent("sec-admin");
    await privileged.makeAdministrator(d.email);
    const detail = await createGameRepository(d.db).getGame(gameId);
    await expect(createGameRepository(d.db).updateGame(gameId, gameInput({ title: "Admin edit" }), detail.version)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("forged JWTs are rejected", async () => {
    const forged = b.accessToken.slice(0, -4) + (b.accessToken.endsWith("AAAA") ? "BBBB" : "AAAA");
    const db = createDataClient({ NEXT_PUBLIC_SUPABASE_URL: env.apiUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.publishableKey }, { accessToken: forged });
    const res = await db.rpc("join_game", { p_game_id: gameId });
    expect(res.error).not.toBeNull();
    expect(res.status).toBe(401);
  });
});

describe("removed games (D05/D09)", () => {
  it("deny ordinary detail, membership and listing access, including to the organizer", async () => {
    const admin = await createStudent("sec-remover");
    const game = await createGameRepository(a.db).createGame(gameInput({ title: "To be removed" }), newRequestId());
    await createParticipationRepository(b.db).joinGame(game.id);
    await privileged.removeGame(game.id, admin.id);

    for (const db of [anon(), a.db, b.db, c.db]) {
      await expect(createGameRepository(db).getGame(game.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
      const listed = await db.from("games").select("id").eq("id", game.id);
      expect(listed.data).toEqual([]);
    }
    await expect(createParticipationRepository(c.db).joinGame(game.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createParticipationRepository(b.db).leaveGame(game.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const detail = await a.db.rpc("update_game", { p_game_id: game.id, p_input: rawPayload(), p_expected_updated_at: game.version });
    expect(codeOf(detail.error)).toBe("NOT_FOUND");
  });

  it("missing and malformed ids look the same as removed", async () => {
    await expect(createGameRepository(anon()).getGame("00000000-0000-4000-8000-000000000000")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createGameRepository(anon()).getGame("not-a-uuid")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
