import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGame, updateGame } from "@/application/games";
import type { GameDetail } from "@/application/dto";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import type { GameFormValues } from "@/domain/game-rules";
import { anon, campusDate, codeOf, createStudent, env, gameInput, newRequestId, privileged, rawPayload, type Student } from "./helpers";

/**
 * Stage 5 (FR-05, FR-06): game create/edit through the same use cases and adapter the Server Actions
 * use, against the local database with students' real sessions. Complements game-rpcs.test.ts
 * (RPC rules), concurrency.test.ts (capacity-edit vs join race) and games-security.test.ts.
 */

let organizer: Student;
let other: Student;
let joiner: Student;
const created: string[] = [];

beforeAll(async () => {
  [organizer, other, joiner] = await Promise.all([
    createStudent("gm-org", { displayName: "GM Organizer" }),
    createStudent("gm-other"),
    createStudent("gm-join"),
  ]);
});

afterAll(async () => {
  // Every successful creation in this file has exactly one organizer membership (phase 06 exit gate).
  if (created.length === 0) return;
  const { rows } = await privileged.query<{ id: string; organizer_rows: number }>(
    `select g.id, (select count(*)::int from public.participations p where p.game_id = g.id and p.user_id = g.organizer_id) as organizer_rows
       from public.games g where g.id = any($1::uuid[])`,
    [created],
  );
  expect(rows).toHaveLength(created.length);
  expect(rows.every((r) => r.organizer_rows === 1)).toBe(true);
});

function form(overrides: Partial<GameFormValues> = {}): GameFormValues {
  return {
    title: "Stage 5 fixture",
    sport: "basketball",
    description: "Integration test fixture. Not a real game.",
    localDate: campusDate(4),
    localTime: "17:30",
    utcOffset: "",
    location: "bric",
    skillLevel: "beginner",
    atmosphere: "casual",
    maxPlayers: "6",
    ...overrides,
  };
}

const now = () => new Date();

async function createVia(student: Student, values: GameFormValues = form()): Promise<GameDetail> {
  const repo = createGameRepository(student.db);
  const result = await createGame({ repo, now, newRequestId }, values, newRequestId());
  if (!result.ok) throw new Error(`create failed: ${result.code} ${result.message}`);
  created.push(result.gameId);
  return repo.getGame(result.gameId);
}

async function row(id: string) {
  const { rows } = await privileged.query(
    `select organizer_id, title, sport_id, description, starts_at, location_id, skill_level, atmosphere, max_players, status, updated_at > created_at as updated
       from public.games where id = $1`,
    [id],
  );
  return rows[0];
}

/** Campus date and time `minutes` from database now. */
async function campusIn(minutes: number): Promise<{ localDate: string; localTime: string }> {
  const { rows } = await privileged.query<{ d: string; t: string }>(
    `select to_char((now() + make_interval(mins => $1)) at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as d,
            to_char((now() + make_interval(mins => $1)) at time zone 'America/Los_Angeles', 'HH24:MI') as t`,
    [minutes],
  );
  return { localDate: rows[0].d, localTime: rows[0].t };
}

describe("create (FR-05)", () => {
  it("stores every field, reads it back for another student, and makes the session user the organizer", async () => {
    const game = await createVia(organizer, form({ title: "  Every field  ", sport: "tennis", location: "tennis_courts", skillLevel: "advanced", atmosphere: "competitive", maxPlayers: "4", description: "Line one\r\nLine two" }));
    expect(await row(game.id)).toMatchObject({
      organizer_id: organizer.id,
      title: "Every field",
      sport_id: "tennis",
      description: "Line one\nLine two",
      location_id: "tennis_courts",
      skill_level: "advanced",
      atmosphere: "competitive",
      max_players: 4,
      status: "active",
      updated: false,
    });
    const seen = await createGameRepository(other.db).getGame(game.id);
    expect(seen).toMatchObject({ title: "Every field", participantCount: 1, spotsLeft: 3, viewer: { isOrganizer: false, isMember: false } });
    expect(seen.organizer).toMatchObject({ id: organizer.id, displayName: "GM Organizer" });
    expect(seen.participants?.map((p) => [p.id, p.isOrganizer])).toEqual([[organizer.id, true]]);
  });

  it("can't be created on someone else's behalf: organizer, status and id are not accepted", async () => {
    const before = await privileged.query("select count(*)::int as n from public.games where organizer_id = $1", [other.id]);
    for (const spoof of [{ organizer_id: other.id }, { status: "removed" }, { id: newRequestId() }, { created_at: "2020-01-01T00:00:00Z" }]) {
      const res = await organizer.db.rpc("create_game", { p_input: rawPayload(spoof), p_request_id: newRequestId() });
      expect(codeOf(res.error), JSON.stringify(spoof)).toBe("VALIDATION");
      expect(Object.keys(JSON.parse(res.error!.hint))).toEqual(Object.keys(spoof));
    }
    const after = await privileged.query("select count(*)::int as n from public.games where organizer_id = $1", [other.id]);
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("visitors can't create games", async () => {
    const res = await anon().rpc("create_game", { p_input: rawPayload(), p_request_id: newRequestId() });
    expect(res.error?.code).toBe("42501");
  });

  it("accepts a start a few minutes ahead and rejects the current minute (database time)", async () => {
    const soon = await campusIn(5);
    const ok = await createGame({ repo: createGameRepository(organizer.db), now, newRequestId }, form(soon), newRequestId());
    expect(ok.ok).toBe(true);
    if (ok.ok) created.push(ok.gameId);

    const past = await campusIn(-1);
    // Skip the app's own check to prove the database refuses it too.
    await expect(createGameRepository(organizer.db).createGame(gameInput(past), newRequestId())).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { localTime: ["Choose a time in the future."] },
    });
  });

  it("a retry with the same request id returns the same game (double submit / lost response)", async () => {
    const repo = createGameRepository(organizer.db);
    const requestId = newRequestId();
    const values = form({ title: "Double submit" });
    const [first, second] = await Promise.all([createGame({ repo, now, newRequestId }, values, requestId), createGame({ repo, now, newRequestId }, values, requestId)]);
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.gameId).toBe(first.gameId);
    created.push(first.gameId);
    const again = await createGame({ repo, now, newRequestId }, values, requestId);
    expect(again.ok && again.gameId).toBe(first.gameId);
    const { rows } = await privileged.query("select count(*)::int as n from public.games where create_request_id = $1", [requestId]);
    expect(rows[0].n).toBe(1);
    expect(await privileged.participantCount(first.gameId)).toBe(1);

    // Same form, different details: refused, and the use case hands out a fresh id for a deliberate new game.
    const changed = await createGame({ repo, now, newRequestId: () => "fresh" }, { ...values, title: "Changed after publishing" }, requestId);
    expect(changed).toMatchObject({ ok: false, code: "IDEMPOTENCY_CONFLICT", requestId: "fresh" });
  });

  it("a failure after the game row is inserted leaves neither a game nor a membership (rollback)", async () => {
    const title = `Rollback probe ${newRequestId()}`;
    // Test-only trigger: make the organizer-membership insert fail for this one title.
    await privileged.query(`
      create or replace function public.bp_test_fail_membership() returns trigger language plpgsql as $$
      begin
        if exists (select 1 from public.games g where g.id = new.game_id and g.title like 'Rollback probe %') then
          raise exception 'forced failure for rollback test';
        end if;
        return new;
      end $$;
      create trigger bp_test_fail_membership before insert on public.participations
        for each row execute function public.bp_test_fail_membership();`);
    try {
      const result = await createGame({ repo: createGameRepository(organizer.db), now, newRequestId }, form({ title }), newRequestId());
      expect(result).toMatchObject({ ok: false, code: "INTERNAL" });
    } finally {
      await privileged.query("drop trigger bp_test_fail_membership on public.participations; drop function public.bp_test_fail_membership();");
    }
    const games = await privileged.query("select id from public.games where title = $1", [title]);
    expect(games.rows).toEqual([]);
    const orphans = await privileged.query("select count(*)::int as n from public.participations p where not exists (select 1 from public.games g where g.id = p.game_id)");
    expect(orphans.rows[0].n).toBe(0);
  });
});

describe("edit (FR-06)", () => {
  it("the organizer changes every field; others see the new values and the Updated note (A06)", async () => {
    const game = await createVia(organizer);
    const repo = createGameRepository(organizer.db);
    const values = form({
      title: "Edited title",
      sport: "frisbee",
      location: "bronco_commons",
      description: "New plan.",
      localDate: campusDate(6),
      localTime: "09:15",
      skillLevel: "all_levels",
      atmosphere: "competitive",
      maxPlayers: "20",
    });
    const result = await updateGame({ repo, now }, game.id, values, game.version);
    expect(result).toEqual({ ok: true, gameId: game.id, message: "Changes saved." });
    const seen = await createGameRepository(other.db).getGame(game.id);
    expect(seen).toMatchObject({ title: "Edited title", sport: "frisbee", location: "bronco_commons", description: "New plan.", skillLevel: "all_levels", atmosphere: "competitive", maxPlayers: 20, isUpdated: true });
    expect(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(new Date(seen.startsAt))).toBe(`${campusDate(6)}, 09:15`);
    expect(await row(game.id)).toMatchObject({ organizer_id: organizer.id, status: "active", updated: true });
  });

  it("saving unchanged values writes nothing and reports it", async () => {
    const game = await createVia(organizer);
    const result = await updateGame({ repo: createGameRepository(organizer.db), now }, game.id, form(), game.version);
    expect(result).toMatchObject({ ok: true, unchanged: true });
    expect((await row(game.id)).updated).toBe(false);
  });

  it("other students, administrators and visitors can't edit it", async () => {
    const game = await createVia(organizer);
    const before = await row(game.id);
    const forbidden = await updateGame({ repo: createGameRepository(other.db), now }, game.id, form({ title: "Hijacked" }), game.version);
    expect(forbidden).toMatchObject({ ok: false, code: "FORBIDDEN" });

    const admin = await createStudent("gm-admin");
    await privileged.makeAdministrator(admin.email);
    const asAdmin = await updateGame({ repo: createGameRepository(admin.db), now }, game.id, form({ title: "Admin edit" }), game.version);
    expect(asAdmin).toMatchObject({ ok: false, code: "FORBIDDEN" });

    const visitor = await anon().rpc("update_game", { p_game_id: game.id, p_input: rawPayload({ title: "Visitor" }), p_expected_updated_at: game.version });
    expect(visitor.error?.code).toBe("42501");
    // Direct table writes are refused too, even for the organizer (only update_game may change a game).
    for (const student of [other, organizer]) {
      const direct = await student.db.from("games").update({ title: "Direct" }).eq("id", game.id).select();
      expect(direct.error?.code).toBe("42501");
    }
    expect(await row(game.id)).toEqual(before);
  });

  it("a stale form can't silently overwrite a newer save; only one of two simultaneous saves wins", async () => {
    const game = await createVia(organizer);
    const repo = createGameRepository(organizer.db);
    const [a, b] = await Promise.all([
      updateGame({ repo, now }, game.id, form({ title: "Tab A" }), game.version),
      updateGame({ repo, now }, game.id, form({ title: "Tab B" }), game.version),
    ]);
    const results = [a, b];
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const loser = results.find((r) => !r.ok);
    expect(loser).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    const winnerTitle = a.ok ? "Tab A" : "Tab B";
    expect((await row(game.id)).title).toBe(winnerTitle);
    // The conflict carries the latest saved state so the organizer can choose; saving over it is explicit.
    if (loser && !loser.ok) {
      expect(loser.latest?.values.title).toBe(winnerTitle);
      const overwrite = await updateGame({ repo, now }, game.id, form({ title: "Chosen over it" }), loser.latest!.version);
      expect(overwrite.ok).toBe(true);
      expect((await row(game.id)).title).toBe("Chosen over it");
    }
  });

  it("capacity can't drop below attendance, and the failed save changes nothing", async () => {
    const game = await createVia(organizer, form({ maxPlayers: "5" }));
    await createParticipationRepository(other.db).joinGame(game.id);
    await createParticipationRepository(joiner.db).joinGame(game.id);
    const repo = createGameRepository(organizer.db);
    const result = await updateGame({ repo, now }, game.id, form({ maxPlayers: "2", title: "Should not save" }), game.version);
    expect(result).toMatchObject({ ok: false, code: "VALIDATION", fieldErrors: { maxPlayers: [expect.stringMatching(/at least 3/)] } });
    expect(await row(game.id)).toMatchObject({ max_players: 5, title: "Stage 5 fixture", updated: false });
    expect(await privileged.participantCount(game.id)).toBe(3);
    // Exactly the attendance is fine; the game is then full.
    const full = await updateGame({ repo, now }, game.id, form({ maxPlayers: "3" }), game.version);
    expect(full.ok).toBe(true);
    expect((await repo.getGame(game.id)).status).toBe("full");
  });

  it("is refused once the game has started, and for removed games", async () => {
    const started = await createVia(organizer);
    await privileged.shiftGameStart(started.id, "-1 minute");
    const repo = createGameRepository(organizer.db);
    const fresh = await repo.getGame(started.id);
    expect(fresh.status).toBe("past");
    expect(await updateGame({ repo, now }, started.id, form({ title: "Too late" }), fresh.version)).toMatchObject({ ok: false, code: "STARTED" });

    const removed = await createVia(organizer);
    await privileged.removeGame(removed.id, other.id);
    expect(await updateGame({ repo, now }, removed.id, form({ title: "Removed" }), removed.version)).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("an organizer can't move the game to a sport its location doesn't offer (A07)", async () => {
    const game = await createVia(organizer);
    const res = await organizer.db.rpc("update_game", {
      p_game_id: game.id,
      p_input: rawPayload({ sport: "swimming", location: "tennis_courts" }),
      p_expected_updated_at: game.version,
    });
    expect(codeOf(res.error)).toBe("VALIDATION");
    expect((await row(game.id)).sport_id).toBe("basketball");
  });
});

describe("start-time race (D05)", () => {
  /** Hold the game row lock in a separate transaction (what a join, another edit or a removal does). */
  async function holdGameLock(gameId: string) {
    const client = new pg.Client({ connectionString: env.dbUrl });
    await client.connect();
    await client.query("begin");
    await client.query("select id from public.games where id = $1 for update", [gameId]);
    return client;
  }

  async function waitForBlockedEdits(n: number) {
    for (let i = 0; i < 100; i++) {
      const { rows } = await privileged.query<{ n: number }>(
        "select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query like '%update_game%'",
      );
      if (rows[0].n >= n) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`expected ${n} blocked update_game calls`);
  }

  it("an edit that waited for the lock past the start time is refused (database clock after the lock)", async () => {
    const game = await createVia(organizer);
    await privileged.shiftGameStart(game.id, "2 seconds");
    const before = await row(game.id);
    const { rows: startRows } = await privileged.query<{ starts_at: Date }>("select starts_at from public.games where id = $1", [game.id]);
    const repo = createGameRepository(organizer.db);
    const version = (await repo.getGame(game.id)).version;

    const lock = await holdGameLock(game.id);
    // The edit begins before kickoff, then waits for the lock. Its new start is days away, so with the
    // old now() check it would commit after kickoff and move a started game back into the future.
    const pending = updateGame({ repo, now }, game.id, form({ title: "Edited after kickoff", localDate: campusDate(5) }), version);
    try {
      await waitForBlockedEdits(1);
      const { rows } = await lock.query<{ before: boolean }>("select clock_timestamp() < starts_at as before from public.games where id = $1", [game.id]);
      expect(rows[0].before, "the edit must be waiting before kickoff for this test to mean anything").toBe(true);
      await new Promise((r) => setTimeout(r, 2_300));
      await lock.query("commit");
    } finally {
      await lock.end();
    }

    expect(await pending).toMatchObject({ ok: false, code: "STARTED" });
    expect(await row(game.id)).toEqual(before);
    const { rows: after } = await privileged.query<{ starts_at: Date }>("select starts_at from public.games where id = $1", [game.id]);
    expect(after[0].starts_at.getTime()).toBe(startRows[0].starts_at.getTime());
    expect((await createGameRepository(other.db).getGame(game.id)).status).toBe("past");
  });
});
