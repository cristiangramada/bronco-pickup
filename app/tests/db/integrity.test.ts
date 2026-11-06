import { beforeAll, describe, expect, it } from "vitest";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { createStudent, gameInput, newRequestId, privileged, type Student } from "./helpers";

/**
 * Constraints and triggers hold even for the database owner (defense in depth below the RPCs),
 * and a failing transaction rolls back every write.
 */

let a: Student;
let b: Student;

beforeAll(async () => {
  [a, b] = await Promise.all([createStudent("int-a"), createStudent("int-b")]);
});

async function inTransaction(fn: (q: (sql: string, params?: unknown[]) => Promise<unknown>) => Promise<void>) {
  const client = await privileged.pool.connect();
  try {
    await client.query("begin");
    await fn((sql, params) => client.query(sql, params));
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

const insertGame = `insert into public.games (organizer_id, title, sport_id, description, starts_at, location_id, skill_level, atmosphere, max_players, create_request_id, create_request_hash)
  values ($1, $2, $3, 'desc', now() + interval '2 days', $4, 'beginner', 'casual', $5, gen_random_uuid(), 'x') returning id`;

describe("check constraints and foreign keys", () => {
  it.each([
    ["capacity 31", [31, "basketball", "bric"]],
    ["capacity 1", [1, "basketball", "bric"]],
    ["sport not at location", [10, "tennis", "bric"]],
    ["unknown sport", [10, "curling", "bric"]],
  ])("rejects %s", async (_name, [max, sport, location]) => {
    await expect(
      inTransaction(async (q) => {
        await q(insertGame, [a.id, "Direct", sport, location, max]);
      }),
    ).rejects.toThrow();
  });

  it("requires the organizer membership by commit time (atomic creation)", async () => {
    await expect(
      inTransaction(async (q) => {
        await q(insertGame, [a.id, "No organizer membership", "basketball", "bric", 10]);
      }),
    ).rejects.toThrow(/games_organizer_membership_required/);
  });

  it("enforces one membership per (game, user)", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput(), newRequestId());
    await expect(privileged.query("insert into public.participations (game_id, user_id) values ($1, $2)", [game.id, a.id])).rejects.toThrow(/duplicate key/);
  });

  it("caps direct inserts at capacity, even for the owner role", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ maxPlayers: 2 }), newRequestId());
    await privileged.query("insert into public.participations (game_id, user_id) values ($1, $2)", [game.id, b.id]);
    const c = await createStudent("int-c");
    await expect(privileged.query("insert into public.participations (game_id, user_id) values ($1, $2)", [game.id, c.id])).rejects.toThrow(/FULL/);
    await expect(privileged.query("update public.games set max_players = 1 where id = $1", [game.id])).rejects.toThrow();
    await expect(privileged.query("delete from public.participations where game_id = $1 and user_id = $2", [game.id, a.id])).rejects.toThrow(/FORBIDDEN/);
    await expect(privileged.query("update public.participations set user_id = $2 where game_id = $1 and user_id = $3", [game.id, c.id, b.id])).rejects.toThrow(/participations_immutable/);
    await expect(privileged.query("update public.games set organizer_id = $2 where id = $1", [game.id, b.id])).rejects.toThrow(/games_immutable_columns/);
    expect(await privileged.participantCount(game.id)).toBe(2);
  });

  it("enforces report target integrity and one report per reporter/target", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput(), newRequestId());
    const insertReport = "insert into public.reports (reporter_id, game_id, message_id, reason) values ($1, $2, $3, $4)";
    await expect(privileged.query(insertReport, [b.id, null, null, "no target"])).rejects.toThrow(/reports_exactly_one_target/);
    await expect(privileged.query(insertReport, [b.id, game.id, "00000000-0000-4000-8000-000000000000", "two targets"])).rejects.toThrow();
    await expect(privileged.query(insertReport, [b.id, game.id, null, "   "])).rejects.toThrow(/reports_reason_length/);
    await privileged.query(insertReport, [b.id, game.id, null, "Looks like spam"]);
    await expect(privileged.query(insertReport, [b.id, game.id, null, "Again"])).rejects.toThrow(/reports_reporter_game_unique/);
    await expect(
      privileged.query("insert into public.reports (reporter_id, game_id, reason, status) values ($1, $2, 'x', 'dismissed')", [a.id, game.id]),
    ).rejects.toThrow(/reports_resolution_consistent/);
  });

  it("enforces message limits and per-author request idempotency", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput(), newRequestId());
    const insertMessage = "insert into public.messages (game_id, author_id, body, request_id) values ($1, $2, $3, $4)";
    await expect(privileged.query(insertMessage, [game.id, a.id, "x".repeat(2001), newRequestId()])).rejects.toThrow(/messages_body_length/);
    await expect(privileged.query(insertMessage, [game.id, a.id, "  ", newRequestId()])).rejects.toThrow(/messages_body_length/);
    const rid = newRequestId();
    await privileged.query(insertMessage, [game.id, a.id, "Hello", rid]);
    await expect(privileged.query(insertMessage, [game.id, a.id, "Hello again", rid])).rejects.toThrow(/messages_author_request_unique/);
  });
});

describe("rollback", () => {
  it("a failure late in a transaction leaves no partial writes", async () => {
    const title = `Rollback ${newRequestId()}`;
    await expect(
      inTransaction(async (q) => {
        const res = (await q(insertGame, [a.id, title, "basketball", "bric", 2])) as { rows: { id: string }[] };
        const id = res.rows[0].id;
        await q("insert into public.participations (game_id, user_id) values ($1, $2)", [id, a.id]);
        await q("insert into public.participations (game_id, user_id) values ($1, $2)", [id, b.id]);
        const c = await createStudent("int-rollback");
        await q("insert into public.participations (game_id, user_id) values ($1, $2)", [id, c.id]); // FULL → abort
      }),
    ).rejects.toThrow(/FULL/);
    const { rows } = await privileged.query("select count(*)::int as n from public.games where title = $1", [title]);
    expect(rows[0].n).toBe(0);
  });

  it("an RPC that fails validation commits nothing (create_game with a bad capacity)", async () => {
    const before = await privileged.query("select count(*)::int as n from public.participations where user_id = $1", [b.id]);
    await expect(createGameRepository(b.db).createGame(gameInput({ maxPlayers: 99 }), newRequestId())).rejects.toMatchObject({ code: "VALIDATION" });
    const after = await privileged.query("select count(*)::int as n from public.participations where user_id = $1", [b.id]);
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("a game delete cascades memberships cleanly (test cleanup path)", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput(), newRequestId());
    await createParticipationRepository(b.db).joinGame(game.id);
    await privileged.query("delete from public.games where id = $1", [game.id]);
    expect(await privileged.participantCount(game.id)).toBe(0);
  });
});
