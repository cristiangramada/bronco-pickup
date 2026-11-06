import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { codeOf, createStudent, env, gameInput, newRequestId, privileged, type Student } from "./helpers";

/**
 * NFR-07 / FR-09: at least 20 distinct authenticated eligible students race for one remaining spot
 * against real PostgreSQL. Exactly one join may succeed and the count may never exceed capacity.
 */

const CONTENDERS = 20;
let organizer: Student;
let filler: Student;
let contenders: Student[];

beforeAll(async () => {
  [organizer, filler] = await Promise.all([createStudent("race-org"), createStudent("race-filler")]);
  contenders = [];
  // Create in small batches to stay friendly to the local Auth server.
  for (let i = 0; i < CONTENDERS; i += 5) {
    contenders.push(...(await Promise.all(Array.from({ length: 5 }, (_, j) => createStudent(`race-${String(i + j).padStart(2, "0")}`)))));
  }
  expect(new Set(contenders.map((s) => s.id)).size).toBe(CONTENDERS);
});

async function gameWithOneSpot(title: string) {
  const game = await createGameRepository(organizer.db).createGame(gameInput({ title, maxPlayers: 3 }), newRequestId());
  await createParticipationRepository(filler.db).joinGame(game.id);
  expect(await privileged.participantCount(game.id)).toBe(2);
  return game;
}

describe("final-slot race through the API (real sessions, PostgREST)", () => {
  it.each([1, 2, 3])("round %i: exactly one of 20 simultaneous joins succeeds", async (round) => {
    const game = await gameWithOneSpot(`Race round ${round}`);
    const results = await Promise.all(contenders.map((s) => s.db.rpc("join_game", { p_game_id: game.id })));

    const winners = results.filter((r) => !r.error);
    const losers = results.filter((r) => r.error);
    expect(winners).toHaveLength(1);
    expect(losers.map((r) => codeOf(r.error))).toEqual(Array(CONTENDERS - 1).fill("FULL"));
    expect(winners[0].data).toMatchObject({ participant_count: 3, spots_left: 0, status: "full", changed: true });

    expect(await privileged.participantCount(game.id)).toBe(3);
    // Cross-view agreement: details, roster and the winner's own membership rows match committed rows.
    const detail = await createGameRepository(filler.db).getGame(game.id);
    expect(detail.participantCount).toBe(3);
    expect(detail.participants).toHaveLength(3);
    const winnerIndex = results.findIndex((r) => !r.error);
    const own = await contenders[winnerIndex].db.from("participations").select("game_id").eq("game_id", game.id);
    expect(own.data).toHaveLength(1);
  });
});

describe("final-slot race on 20 parallel database connections", () => {
  it("exactly one join commits when 20 sessions call join_game at the same instant", async () => {
    const game = await gameWithOneSpot("Race (direct connections)");
    const clients = await Promise.all(
      contenders.map(async (s) => {
        const client = new pg.Client({ connectionString: env.dbUrl });
        await client.connect();
        // Impersonate exactly what PostgREST does for this student's JWT: role + claims, no privileges added.
        await client.query("begin");
        await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: s.id, role: "authenticated" })]);
        await client.query("set local role authenticated");
        return client;
      }),
    );
    try {
      const outcomes = await Promise.all(
        clients.map(async (client) => {
          try {
            await client.query("select public.join_game($1)", [game.id]);
            await client.query("commit");
            return "joined";
          } catch (err) {
            await client.query("rollback");
            return (err as { message: string }).message;
          }
        }),
      );
      expect(outcomes.filter((o) => o === "joined")).toHaveLength(1);
      expect(outcomes.filter((o) => o === "FULL")).toHaveLength(CONTENDERS - 1);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
    expect(await privileged.participantCount(game.id)).toBe(3);
  });
});

describe("capacity edits racing joins", () => {
  it.each([1, 2, 3])("round %i: capacity never drops below attendance and is never exceeded", async (round) => {
    const repo = createGameRepository(organizer.db);
    const game = await repo.createGame(gameInput({ title: `Capacity race ${round}`, maxPlayers: 10 }), newRequestId());
    await Promise.all(contenders.slice(0, 4).map((s) => createParticipationRepository(s.db).joinGame(game.id))); // 5 players

    const shrink = organizer.db.rpc("update_game", {
      p_game_id: game.id,
      p_input: {
        title: `Capacity race ${round}`, sport: "basketball", description: "Integration test fixture. Not a real game.",
        local_date: gameInput().localDate, local_time: "18:00", timezone: "America/Los_Angeles",
        location: "bric", skill_level: "all_levels", atmosphere: "casual", max_players: 6,
      },
      p_expected_updated_at: game.version,
    });
    const joins = contenders.slice(4, 14).map((s) => s.db.rpc("join_game", { p_game_id: game.id }));
    const [shrinkResult, ...joinResults] = await Promise.all([shrink, ...joins]);

    const { rows } = await privileged.query<{ max_players: number; n: number }>(
      "select g.max_players, (select count(*)::int from public.participations p where p.game_id = g.id) as n from public.games g where g.id = $1",
      [game.id],
    );
    const { max_players: finalMax, n: finalCount } = rows[0];
    const joinedNow = joinResults.filter((r) => !r.error).length;

    expect(finalCount).toBeLessThanOrEqual(finalMax);
    expect(finalCount).toBe(5 + joinedNow);
    expect(joinResults.filter((r) => r.error).every((r) => codeOf(r.error) === "FULL")).toBe(true);
    if (shrinkResult.error) {
      expect(codeOf(shrinkResult.error)).toBe("VALIDATION"); // joins got there first: attendance > 6
      expect(finalMax).toBe(10);
    } else {
      expect(finalMax).toBe(6);
      expect(finalCount).toBeLessThanOrEqual(6);
    }
  });
});

describe("concurrent create retries", () => {
  it("10 simultaneous create_game calls with one request id create exactly one game", async () => {
    const requestId = newRequestId();
    const repo = createGameRepository(organizer.db);
    const results = await Promise.all(Array.from({ length: 10 }, () => repo.createGame(gameInput({ title: "Concurrent retry" }), requestId)));
    expect(new Set(results.map((g) => g.id)).size).toBe(1);
    const { rows } = await privileged.query("select count(*)::int as n from public.games where create_request_id = $1", [requestId]);
    expect(rows[0].n).toBe(1);
    expect(await privileged.participantCount(results[0].id)).toBe(1);
  });
});
