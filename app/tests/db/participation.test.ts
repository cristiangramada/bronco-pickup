import { randomBytes } from "node:crypto";
import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import type { MyGameCard } from "@/application/dto";
import { loadMyGames } from "@/application/my-games";
import { changeParticipation } from "@/application/participation";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { createMyGamesRepository } from "@/data/my-games-repository";
import { anon, createStudent, env, gameInput, newRequestId, privileged, type Student } from "./helpers";

/**
 * Stage 7 (FR-08, FR-09, NFR-07; phase 08) against the real local stack: students' own sessions
 * through PostgREST for every assertion, privileged SQL only for fixtures (start times, removal,
 * holding a lock) and for reading committed rows.
 *
 * After every successful join/leave, `expectViewsAgree` checks that the committed rows, the
 * returned result, get_game (count, roster, spots, status), the discovery card (list_games) and each
 * tracked student's My Games (Stage 8 use case: membership, counts, status, role) all say the same thing.
 */

const TOKEN = `ptc${randomBytes(3).toString("hex")}`;
const POOL = 25;
let organizer: Student;
let observer: Student;
let pool: Student[];

beforeAll(async () => {
  [organizer, observer] = await Promise.all([createStudent("part-org", { displayName: "Part Organizer" }), createStudent("part-observer")]);
  pool = [];
  for (let i = 0; i < POOL; i += 5) {
    pool.push(...(await Promise.all(Array.from({ length: Math.min(5, POOL - i) }, (_, j) => createStudent(`part-${String(i + j).padStart(2, "0")}`)))));
  }
  expect(new Set(pool.map((s) => s.id)).size).toBe(POOL);
});

let titleSeq = 0;
async function newGame(maxPlayers: number, label = "game") {
  const title = `${TOKEN} ${label} ${++titleSeq}`;
  return createGameRepository(organizer.db).createGame(gameInput({ title, maxPlayers }), newRequestId());
}

const participation = (s: Student) => createParticipationRepository(s.db);

/**
 * My Games (FR-11) through the Stage 8 use case: loadMyGames → list_my_games with the student's own
 * session, following Later games cursors until the whole Upcoming view has been read. Returns every
 * card (the agreement check compares its counts too).
 */
async function myGameCards(s: Student): Promise<MyGameCard[]> {
  const repo = createMyGamesRepository(s.db);
  const cards: MyGameCard[] = [];
  let cursor: string | null = null;
  for (let pages = 0; pages < 100; pages++) {
    const result = await loadMyGames(repo, "upcoming", cursor, 50);
    if (!result.ok) throw new Error(`my games: ${result.code} ${result.message}`);
    cards.push(...result.page.items);
    if (!result.page.nextCursor) {
      expect(cards).toHaveLength(result.page.total);
      return cards;
    }
    cursor = result.page.nextCursor;
  }
  throw new Error("my games: too many pages");
}

async function myGames(s: Student): Promise<string[]> {
  const ids = (await myGameCards(s)).map((c) => c.id);
  expect(new Set(ids).size, "each game appears once in My Games").toBe(ids.length);
  return ids.sort();
}

async function committedMembers(gameId: string): Promise<string[]> {
  const { rows } = await privileged.query<{ user_id: string }>("select user_id from public.participations where game_id = $1", [gameId]);
  return rows.map((r) => r.user_id).sort();
}

let agreementChecks = 0;

/** Every view of one game agrees with the committed rows (and with `returned`, when given). */
async function expectViewsAgree(
  game: { id: string; title: string; maxPlayers: number },
  tracked: Student[],
  returned?: { participantCount: number; spotsLeft: number; status: string; isMember: boolean; who: Student },
) {
  const members = await committedMembers(game.id);
  const n = members.length;
  const spotsLeft = game.maxPlayers - n;
  const status = n >= game.maxPlayers ? "full" : "open";
  expect(n).toBeLessThanOrEqual(game.maxPlayers);
  expect(members).toContain(organizer.id);

  if (returned) {
    expect(returned.participantCount).toBe(n);
    expect(returned.spotsLeft).toBe(spotsLeft);
    expect(returned.status).toBe(status);
    expect(returned.isMember).toBe(members.includes(returned.who.id));
  }

  const detail = await createGameRepository(observer.db).getGame(game.id);
  expect(detail).toMatchObject({ participantCount: n, spotsLeft, status, maxPlayers: game.maxPlayers });
  expect(detail.participants!.map((p) => p.id).sort()).toEqual(members);
  const visitorDetail = await createGameRepository(anon()).getGame(game.id);
  expect(visitorDetail).toMatchObject({ participantCount: n, spotsLeft, status, participants: null });

  const { data, error } = await observer.db.rpc("list_games", { p_query: game.title, p_limit: 50 });
  expect(error).toBeNull();
  const cards = (data as { items: { id: string; participant_count: number; spots_left: number; status: string }[] }).items.filter((c) => c.id === game.id);
  expect(cards).toHaveLength(1);
  expect(cards[0]).toMatchObject({ participant_count: n, spots_left: spotsLeft, status });

  for (const s of tracked) {
    const own = (await myGameCards(s)).filter((c) => c.id === game.id);
    expect(own.length, `My Games of ${s.email}`).toBe(members.includes(s.id) ? 1 : 0);
    if (own.length === 1) {
      expect(own[0]).toMatchObject({ participantCount: n, spotsLeft, status, maxPlayers: game.maxPlayers, isOrganizer: s.id === organizer.id });
    }
    const viewer = (await createGameRepository(s.db).getGame(game.id)).viewer;
    expect(viewer?.isMember).toBe(members.includes(s.id));
  }
  agreementChecks++;
}

describe("join and leave keep every view in agreement (model check)", () => {
  it("60 scripted operations by 6 students on a 4-player game match a reference model after every step", async () => {
    const game = await newGame(4, "model");
    const students = [organizer, ...pool.slice(0, 5)];
    const model = new Set<string>([organizer.id]);
    // Deterministic pseudo-random script (LCG), so a failure can be replayed.
    let seed = 20261107;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    let successes = 0;
    let refusals = 0;

    for (let step = 0; step < 60; step++) {
      const who = students[Math.floor(next() * students.length)];
      const action = next() < 0.55 ? "join" : "leave";
      const wasMember = model.has(who.id);
      try {
        const r = action === "join" ? await participation(who).joinGame(game.id) : await participation(who).leaveGame(game.id);
        if (action === "join") {
          expect(model.size < 4 || wasMember, `step ${step}: join should have been FULL`).toBe(true);
          expect(r.changed).toBe(!wasMember);
          model.add(who.id);
        } else {
          expect(who.id).not.toBe(organizer.id);
          expect(r.changed).toBe(wasMember);
          model.delete(who.id);
        }
        successes++;
        await expectViewsAgree(game, students, { ...r, who });
        expect(await committedMembers(game.id)).toEqual([...model].sort());
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (action === "join") {
          expect(code, `step ${step}`).toBe("FULL");
          expect(wasMember).toBe(false);
          expect(model.size).toBe(4);
        } else {
          expect(code, `step ${step}`).toBe("FORBIDDEN");
          expect(who.id).toBe(organizer.id);
        }
        refusals++;
        expect(await committedMembers(game.id)).toEqual([...model].sort());
      }
    }
    // The script must exercise both paths, or it proves little.
    expect(successes).toBeGreaterThan(30);
    expect(refusals).toBeGreaterThan(3);
  });
});

describe("final-slot race through the application use case (NFR-07)", () => {
  it("25 students race for one spot: exactly one joined, 24 told it's full, and all views agree", async () => {
    const game = await newGame(3, "final slot");
    await participation(observer).joinGame(game.id); // 2 of 3

    const outcomes = await Promise.all(pool.map((s) => changeParticipation(participation(s), "join", game.id)));
    expect(outcomes.filter((o) => o.kind === "joined")).toHaveLength(1);
    const losers = outcomes.filter((o) => o.kind !== "joined");
    expect(losers).toHaveLength(POOL - 1);
    expect(losers.every((o) => o.kind === "full" && o.title === "This game is full")).toBe(true);

    const winner = pool[outcomes.findIndex((o) => o.kind === "joined")];
    const won = outcomes.find((o) => o.ok);
    expect(won && won.ok && won.result).toMatchObject({ participantCount: 3, spotsLeft: 0, status: "full", isMember: true });
    expect(await committedMembers(game.id)).toEqual([organizer.id, observer.id, winner.id].sort());
    await expectViewsAgree(game, pool);
  });
});

describe("duplicate requests", () => {
  it("10 simultaneous joins by one student add one membership; exactly one reports a change", async () => {
    const game = await newGame(10, "double join");
    const s = pool[0];
    const results = await Promise.all(Array.from({ length: 10 }, () => participation(s).joinGame(game.id)));
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    expect(results.every((r) => r.isMember && r.participantCount === 2)).toBe(true);
    expect(await committedMembers(game.id)).toEqual([organizer.id, s.id].sort());
    await expectViewsAgree(game, [s]);
  });

  it("10 simultaneous leaves by one student remove one membership; exactly one reports a change", async () => {
    const game = await newGame(10, "double leave");
    const s = pool[1];
    await participation(s).joinGame(game.id);
    const results = await Promise.all(Array.from({ length: 10 }, () => participation(s).leaveGame(game.id)));
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    expect(results.every((r) => !r.isMember && r.participantCount === 1)).toBe(true);
    await expectViewsAgree(game, [s]);
  });

  it("a retry after a lost response is an unchanged success, never a second membership", async () => {
    const game = await newGame(2, "lost response");
    const s = pool[2];
    await participation(s).joinGame(game.id); // the response the student never saw
    const retry = await changeParticipation(participation(s), "join", game.id);
    // The game is full now, but the retrying member is told they're in, not "full".
    expect(retry).toMatchObject({ ok: true, kind: "already_joined", result: { participantCount: 2, status: "full" } });
    await expectViewsAgree(game, [s]);
  });
});

describe("join versus leave", () => {
  it.each([1, 2, 3, 4, 5])("round %i: a leave and a join on a full game never exceed capacity", async () => {
    const game = await newGame(3, "join vs leave");
    const [leaver, member, joiner] = pool.slice(3, 6);
    await participation(leaver).joinGame(game.id);
    await participation(member).joinGame(game.id); // full: 3 of 3
    const [left, joined] = await Promise.allSettled([participation(leaver).leaveGame(game.id), participation(joiner).joinGame(game.id)]);
    expect(left.status).toBe("fulfilled");
    const members = await committedMembers(game.id);
    if (joined.status === "fulfilled") {
      expect(members).toEqual([organizer.id, member.id, joiner.id].sort());
    } else {
      expect((joined.reason as { code: string }).code).toBe("FULL");
      expect(members).toEqual([organizer.id, member.id].sort());
    }
    await expectViewsAgree(game, [leaver, member, joiner]);
  });

  it("10 joiners against 2 leavers on a full game: joins never outnumber freed spots", async () => {
    const game = await newGame(5, "many vs few");
    const leavers = pool.slice(6, 8);
    const members = pool.slice(8, 10);
    const joiners = pool.slice(10, 20);
    for (const s of [...leavers, ...members]) await participation(s).joinGame(game.id); // 5 of 5
    const results = await Promise.allSettled([...leavers.map((s) => participation(s).leaveGame(game.id)), ...joiners.map((s) => participation(s).joinGame(game.id))]);
    expect(results.slice(0, 2).every((r) => r.status === "fulfilled")).toBe(true);
    const joinResults = results.slice(2);
    const joinedCount = joinResults.filter((r) => r.status === "fulfilled").length;
    expect(joinedCount).toBeLessThanOrEqual(2);
    expect(joinResults.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason.code === "FULL")).toBe(true);
    expect((await committedMembers(game.id)).length).toBe(3 + joinedCount);
    await expectViewsAgree(game, [...leavers, ...members, ...joiners]);
  });
});

describe("the organizer (D03/A04)", () => {
  it("counts as one player, can't join twice and can't leave", async () => {
    const game = await newGame(2, "organizer counts");
    const own = await participation(organizer).joinGame(game.id);
    expect(own).toMatchObject({ changed: false, isMember: true, participantCount: 1, spotsLeft: 1 });
    await participation(pool[0]).joinGame(game.id);
    await expect(participation(pool[1]).joinGame(game.id)).rejects.toMatchObject({ code: "FULL" });
    const leave = await changeParticipation(participation(organizer), "leave", game.id);
    expect(leave).toMatchObject({ ok: false, kind: "forbidden", message: "The organizer cannot leave their own game." });
    const detail = await createGameRepository(observer.db).getGame(game.id);
    expect(detail.participants!.filter((p) => p.isOrganizer).map((p) => p.id)).toEqual([organizer.id]);
    await expectViewsAgree(game, [organizer, pool[0], pool[1]]);
  });
});

/** Open a privileged transaction holding the game's row lock (as an edit or moderation would). */
async function holdGameLock(gameId: string) {
  const client = new pg.Client({ connectionString: env.dbUrl });
  await client.connect();
  await client.query("begin");
  await client.query("select id from public.games where id = $1 for update", [gameId]);
  return client;
}

/** Wait until `n` join_game/leave_game calls are blocked on a lock. */
async function waitForBlocked(n: number) {
  for (let i = 0; i < 100; i++) {
    const { rows } = await privileged.query<{ n: number }>(
      "select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and (query like '%join_game%' or query like '%leave_game%')",
    );
    if (rows[0].n >= n) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`expected ${n} blocked calls`);
}

describe("removal races (D05/D09)", () => {
  it("joins waiting behind a removal are refused as unavailable once it commits", async () => {
    const game = await newGame(10, "removal wait");
    const lock = await holdGameLock(game.id);
    const joiners = pool.slice(0, 5);
    const pending = joiners.map((s) => changeParticipation(participation(s), "join", game.id));
    try {
      await waitForBlocked(5);
      await lock.query("update public.games set status = 'removed', removed_at = now(), removed_by = organizer_id where id = $1", [game.id]);
      await lock.query("commit");
    } finally {
      await lock.end();
    }
    const outcomes = await Promise.all(pending);
    expect(outcomes.map((o) => o.kind)).toEqual(Array(5).fill("unavailable"));
    expect(await committedMembers(game.id)).toEqual([organizer.id]);
    for (const s of [organizer, ...joiners]) expect(await myGames(s)).not.toContain(game.id);
    await expect(createGameRepository(observer.db).getGame(game.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("joins and a simultaneous removal: whatever committed first holds, and nothing leaks after", async () => {
    const game = await newGame(10, "removal race");
    const joiners = pool.slice(5, 15);
    const [, ...outcomes] = await Promise.all([
      privileged.removeGame(game.id, organizer.id),
      ...joiners.map((s) => changeParticipation(participation(s), "join", game.id)),
    ]);
    expect(outcomes.every((o) => o.kind === "joined" || o.kind === "unavailable")).toBe(true);
    const joined = joiners.filter((_, i) => outcomes[i].kind === "joined").map((s) => s.id);
    expect(await committedMembers(game.id)).toEqual([organizer.id, ...joined].sort());
    // Removed: hidden from details, discovery and every member's My Games; leaving is refused too.
    for (const s of [organizer, ...joiners]) expect(await myGames(s)).not.toContain(game.id);
    const { data } = await observer.db.rpc("list_games", { p_query: game.title });
    expect((data as { items: unknown[] }).items).toHaveLength(0);
    if (joined.length > 0) {
      const member = joiners.find((s) => s.id === joined[0])!;
      expect(await changeParticipation(participation(member), "leave", game.id)).toMatchObject({ kind: "unavailable" });
    }
  });
});

describe("start-time races (D05)", () => {
  it("joins and leaves that waited for the lock past the start time are refused (database clock after the lock)", async () => {
    const game = await newGame(10, "kickoff");
    const member = pool[20];
    await participation(member).joinGame(game.id);
    await privileged.shiftGameStart(game.id, "2 seconds");
    const lock = await holdGameLock(game.id);
    // These transactions begin before kickoff and then wait for the lock.
    const joiners = pool.slice(21, 25);
    const pending = [
      ...joiners.map((s) => changeParticipation(participation(s), "join", game.id)),
      changeParticipation(participation(member), "leave", game.id),
    ];
    try {
      await waitForBlocked(5);
      const { rows } = await lock.query<{ before: boolean }>("select clock_timestamp() < starts_at as before from public.games where id = $1", [game.id]);
      expect(rows[0].before, "the calls must be waiting before kickoff for this test to mean anything").toBe(true);
      await new Promise((r) => setTimeout(r, 2_300));
      await lock.query("commit");
    } finally {
      await lock.end();
    }
    const outcomes = await Promise.all(pending);
    expect(outcomes.map((o) => o.kind)).toEqual(Array(5).fill("started"));
    expect(await committedMembers(game.id)).toEqual([organizer.id, member.id].sort());
    // Started games leave My Games (D05) but stay readable by direct link with the final roster.
    expect(await myGames(member)).not.toContain(game.id);
    expect(await createGameRepository(member.db).getGame(game.id)).toMatchObject({ status: "past", participantCount: 2, viewer: { isMember: true } });
  });
});

describe("authorization and bypass attempts", () => {
  it("join_game/leave_game take no actor: naming another user is not a callable signature", async () => {
    const game = await newGame(10, "no actor");
    const victim = pool[0];
    for (const fn of ["join_game", "leave_game"] as const) {
      const res = await pool[1].db.rpc(fn as "join_game", { p_game_id: game.id, p_user_id: victim.id } as never);
      expect(res.error?.code, fn).toBe("PGRST202");
    }
    expect(await committedMembers(game.id)).toEqual([organizer.id]);
  });

  it("leave_game removes only the caller's own membership", async () => {
    const game = await newGame(10, "own only");
    const [b, c] = pool.slice(2, 4);
    await participation(b).joinGame(game.id);
    await participation(c).joinGame(game.id);
    const r = await participation(b).leaveGame(game.id);
    expect(r).toMatchObject({ changed: true, isMember: false, participantCount: 2 });
    expect(await committedMembers(game.id)).toEqual([organizer.id, c.id].sort());
    // Direct deletes of someone else's row are refused at the privilege level (no DELETE grant).
    const del = await b.db.from("participations").delete().eq("game_id", game.id).eq("user_id", c.id);
    expect(del.error?.code).toBe("42501");
    await expectViewsAgree(game, [b, c]);
  });

  it("only signed-in students can execute join/leave; no API role can write memberships directly", async () => {
    const { rows } = await privileged.query<{ role: string; fn: string; allowed: boolean }>(
      `select r.role, f.fn, has_function_privilege(r.role, f.fn, 'execute') as allowed
         from unnest(array['anon', 'authenticated', 'service_role']) as r (role)
         cross join unnest(array['public.join_game(uuid)', 'public.leave_game(uuid)']) as f (fn)
        order by 1, 2`,
    );
    expect(rows.filter((r) => r.allowed).map((r) => `${r.role} ${r.fn}`)).toEqual(["authenticated public.join_game(uuid)", "authenticated public.leave_game(uuid)"]);

    const { rows: tablePrivs } = await privileged.query<{ role: string; priv: string }>(
      `select r.role, p.priv
         from unnest(array['anon', 'authenticated', 'service_role']) as r (role)
         cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as p (priv)
        where has_table_privilege(r.role, 'public.participations', p.priv)
        order by 1, 2`,
    );
    expect(tablePrivs).toEqual([{ role: "authenticated", priv: "SELECT" }]);

    // Stage 11 attaches the helpers to participant-only message policies.
    const { rows: helpers } = await privileged.query<{ n: number }>(
      `select count(*)::int as n
         from unnest(array['anon', 'authenticated', 'service_role']) as r (role)
         cross join unnest(array['app_private.can_read_game_messages(uuid)', 'app_private.can_post_game_message(uuid)']) as f (fn)
        where has_function_privilege(r.role, f.fn, 'execute')`,
    );
    expect(helpers[0].n).toBe(2);
  });

  it("visitors are asked to sign in; nothing is written", async () => {
    const game = await newGame(10, "visitor");
    for (const action of ["join", "leave"] as const) {
      expect(await changeParticipation(createParticipationRepository(anon()), action, game.id)).toMatchObject({ ok: false, kind: "signed_out" });
    }
    expect(await committedMembers(game.id)).toEqual([organizer.id]);
  });

  it("a session whose account became ineligible (unconfirmed, banned) can't join or leave", async () => {
    const game = await newGame(10, "ineligible");
    const [unconfirmed, banned] = await Promise.all([createStudent("part-unconfirmed"), createStudent("part-banned")]);
    await participation(banned).joinGame(game.id);
    // The access tokens stay valid; eligibility is re-checked in the database on every call.
    await privileged.query("update auth.users set email_confirmed_at = null where id = $1", [unconfirmed.id]);
    await privileged.authAdmin().updateUserById(banned.id, { ban_duration: "24h" });

    expect(await changeParticipation(participation(unconfirmed), "join", game.id)).toMatchObject({ kind: "forbidden" });
    expect(await changeParticipation(participation(banned), "leave", game.id)).toMatchObject({ kind: "forbidden" });
    expect(await committedMembers(game.id)).toEqual([organizer.id, banned.id].sort());
  });

  it("malformed and unknown game ids are unavailable", async () => {
    expect(await changeParticipation(participation(pool[0]), "join", "not-a-uuid")).toMatchObject({ kind: "unavailable" });
    expect(await changeParticipation(participation(pool[0]), "join", "00000000-0000-4000-8000-000000000000")).toMatchObject({ kind: "unavailable" });
    expect(await changeParticipation(participation(pool[0]), "leave", "00000000-0000-4000-8000-000000000000")).toMatchObject({ kind: "unavailable" });
  });
});

/** Evaluate the D08 helpers as `student` would (auth.uid() from the JWT claims PostgREST sets). */
async function messagePermission(student: Student, gameId: string): Promise<{ read: boolean; post: boolean }> {
  const client = await privileged.pool.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: student.id, role: "authenticated" })]);
    const { rows } = await client.query<{ read: boolean; post: boolean }>(
      "select app_private.can_read_game_messages($1) as read, app_private.can_post_game_message($1) as post",
      [gameId],
    );
    await client.query("commit");
    return rows[0];
  } finally {
    client.release();
  }
}

describe("message permission follows membership immediately (D08)", () => {
  it("joining grants it, leaving revokes it in the same commit, start stops posting, removal stops everything", async () => {
    const game = await newGame(10, "room access");
    const [member, outsider] = pool.slice(4, 6);
    expect(await messagePermission(organizer, game.id)).toEqual({ read: true, post: true });
    expect(await messagePermission(member, game.id)).toEqual({ read: false, post: false });

    await participation(member).joinGame(game.id);
    expect(await messagePermission(member, game.id)).toEqual({ read: true, post: true });
    await participation(member).leaveGame(game.id);
    expect(await messagePermission(member, game.id)).toEqual({ read: false, post: false });
    expect(await messagePermission(outsider, game.id)).toEqual({ read: false, post: false });

    await participation(member).joinGame(game.id);
    await privileged.shiftGameStart(game.id, "-1 minute");
    // Past games: current participants keep reading history but can't post (D05).
    expect(await messagePermission(member, game.id)).toEqual({ read: true, post: false });
    await privileged.removeGame(game.id, organizer.id);
    expect(await messagePermission(member, game.id)).toEqual({ read: false, post: false });
    expect(await messagePermission(organizer, game.id)).toEqual({ read: false, post: false });
  });

  it("message reads are available only to current participants", async () => {
    const game = await newGame(10, "room table access");
    const member = await organizer.db.from("messages").select("id").eq("game_id", game.id).limit(1);
    expect(member.error).toBeNull();
    const outsider = await pool[4].db.from("messages").select("id").eq("game_id", game.id).limit(1);
    expect(outsider.error).toBeNull();
    expect(outsider.data).toEqual([]);
  });
});

describe("evidence", () => {
  it("ran the cross-view agreement check after every successful join/leave above", () => {
    // 1 per model success (>30), plus one per race/duplicate/organizer/bypass case.
    console.info(`[participation] cross-view agreement checks passed: ${agreementChecks}`);
    expect(agreementChecks).toBeGreaterThan(40);
  });
});
