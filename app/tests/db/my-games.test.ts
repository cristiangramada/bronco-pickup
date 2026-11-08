import { beforeAll, describe, expect, it } from "vitest";
import type { MyGameCard } from "@/application/dto";
import { loadMyGames } from "@/application/my-games";
import { changeParticipation } from "@/application/participation";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { createMyGamesRepository } from "@/data/my-games-repository";
import { encodeCursor } from "@/domain/discovery-rules";
import { myGamesFingerprint, type MyGamesView } from "@/domain/my-games-rules";
import { anon, campusDate, codeOf, createStudent, env, gameInput, newRequestId, privileged, type Student } from "./helpers";

/**
 * Stage 8 (FR-11, NFR-06, NFR-07; phase 09): list_my_games through the same adapter and use case the
 * /my-games page uses, with students' real sessions. Privileged SQL only moves start times, removes
 * games, makes accounts ineligible and reads committed rows.
 *
 * Isolation: the students here are created by this file, so their whole schedule is known. Titles
 * carry a run token so discovery comparisons can search for exactly these games.
 */

const T = `mg${env.runId.toLowerCase().replace(/[^a-z0-9]/g, "")}z`;

let alice: Student;
let bob: Student;
let carol: Student;
let dave: Student;

beforeAll(async () => {
  [alice, bob, carol, dave] = await Promise.all([
    createStudent("mg-alice", { displayName: "Alice Host" }),
    createStudent("mg-bob", { displayName: "Bob Host" }),
    createStudent("mg-carol", { displayName: "Carol" }),
    createStudent("mg-dave", { displayName: "Dave" }),
  ]);
});

let seq = 0;
async function host(s: Student, day: number, opts: { time?: string; maxPlayers?: number; label?: string } = {}) {
  const title = `${T} ${opts.label ?? "game"} ${++seq}`;
  return createGameRepository(s.db).createGame(
    gameInput({ title, localDate: campusDate(day), localTime: opts.time ?? "18:00", maxPlayers: opts.maxPlayers ?? 10 }),
    newRequestId(),
  );
}

const join = (s: Student, id: string) => changeParticipation(createParticipationRepository(s.db), "join", id);
const leave = (s: Student, id: string) => changeParticipation(createParticipationRepository(s.db), "leave", id);

/** A whole view, page by page through Later games cursors. */
async function schedule(s: Student, view: MyGamesView = "upcoming", limit = 50): Promise<{ cards: MyGameCard[]; counts: Record<MyGamesView, number>; pages: number }> {
  const repo = createMyGamesRepository(s.db);
  const cards: MyGameCard[] = [];
  let cursor: string | null = null;
  for (let pages = 1; pages <= 50; pages++) {
    const result = await loadMyGames(repo, view, cursor, limit);
    if (!result.ok) throw new Error(`my games: ${result.code}`);
    cards.push(...result.page.items);
    if (!result.page.nextCursor) {
      expect(cards).toHaveLength(result.page.total);
      return { cards, counts: result.page.counts, pages };
    }
    cursor = result.page.nextCursor;
  }
  throw new Error("too many pages");
}
const ids = async (s: Student, view: MyGamesView = "upcoming") => (await schedule(s, view)).cards.map((c) => c.id);

/** Committed truth: future active games the student organizes or is a member of, in (starts_at, id) order. */
async function expectedSchedule(s: Student, view: MyGamesView = "upcoming"): Promise<string[]> {
  const { rows } = await privileged.query<{ id: string }>(
    `select g.id from public.games g
      where g.status = 'active' and g.starts_at > now()
        and (g.organizer_id = $1 or ($2 = 'upcoming' and exists (select 1 from public.participations p where p.game_id = g.id and p.user_id = $1)))
      order by g.starts_at, g.id`,
    [s.id, view],
  );
  return rows.map((r) => r.id);
}

/** My Games agrees with committed rows, get_game and the discovery card for every game listed. */
async function expectAgreement(s: Student) {
  const { cards, counts } = await schedule(s);
  expect(cards.map((c) => c.id), `schedule of ${s.email}`).toEqual(await expectedSchedule(s));
  expect(counts.upcoming).toBe(cards.length);
  expect(counts.hosting).toBe((await expectedSchedule(s, "hosting")).length);
  expect(cards.filter((c) => c.isOrganizer).map((c) => c.id)).toEqual(await expectedSchedule(s, "hosting"));
  for (const card of cards) {
    const { rows } = await privileged.query<{ n: number; max_players: number; organizer_id: string }>(
      "select (select count(*)::int from public.participations p where p.game_id = g.id) as n, g.max_players, g.organizer_id from public.games g where g.id = $1",
      [card.id],
    );
    const { n, max_players, organizer_id } = rows[0];
    const status = n >= max_players ? "full" : "open";
    expect(card).toMatchObject({ participantCount: n, maxPlayers: max_players, spotsLeft: max_players - n, status, isOrganizer: organizer_id === s.id });
    const detail = await createGameRepository(s.db).getGame(card.id);
    expect(detail).toMatchObject({ participantCount: n, spotsLeft: max_players - n, status, startsAt: card.startsAt, title: card.title });
    expect(detail.viewer).toEqual({ isOrganizer: card.isOrganizer, isMember: true });
    expect(card.organizerName).toBe(detail.organizer!.displayName);
    const { data, error } = await s.db.rpc("list_games", { p_query: card.title, p_limit: 50 });
    expect(error).toBeNull();
    const listed = (data as { items: { id: string; participant_count: number; spots_left: number; status: string; starts_at: string }[] }).items.filter((c) => c.id === card.id);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ participant_count: n, spots_left: max_players - n, status });
  }
}

describe("hosted and joined games (FR-11)", () => {
  it("each student's Upcoming is their hosted plus joined games, once each, in discovery order; Hosting is only their own", async () => {
    const a1 = await host(alice, 2, { label: "alice early" });
    const a2 = await host(alice, 6, { label: "alice late" });
    const b1 = await host(bob, 4, { label: "bob mid" });
    expect(await join(alice, b1.id)).toMatchObject({ kind: "joined" });
    expect(await join(bob, a1.id)).toMatchObject({ kind: "joined" });

    const aliceUp = await schedule(alice);
    expect(aliceUp.cards.map((c) => [c.id, c.isOrganizer])).toEqual([
      [a1.id, true],
      [b1.id, false],
      [a2.id, true],
    ]);
    expect(aliceUp.counts).toEqual({ upcoming: 3, hosting: 2 });
    expect(await ids(alice, "hosting")).toEqual([a1.id, a2.id]);
    // The organizer is also a member (D03), but the game is listed once, as hosted.
    const { rows } = await privileged.query("select 1 from public.participations where game_id = $1 and user_id = $2", [a1.id, alice.id]);
    expect(rows).toHaveLength(1);

    expect((await schedule(bob)).cards.map((c) => [c.id, c.isOrganizer])).toEqual([
      [a1.id, false],
      [b1.id, true],
    ]);
    expect(await ids(bob, "hosting")).toEqual([b1.id]);
    expect(await schedule(carol)).toMatchObject({ cards: [], counts: { upcoming: 0, hosting: 0 } });

    // Discovery lists the same games in the same order.
    const { data } = await alice.db.rpc("list_games", { p_query: T, p_limit: 50 });
    const discoveryOrder = (data as { items: { id: string }[] }).items.map((c) => c.id).filter((id) => [a1.id, a2.id, b1.id].includes(id));
    expect(discoveryOrder).toEqual(aliceUp.cards.map((c) => c.id));

    await expectAgreement(alice);
    await expectAgreement(bob);
  });

  it("games at the same start time are ordered by id, as in discovery", async () => {
    const same = await Promise.all([1, 2, 3].map(() => host(carol, 9, { time: "07:30", label: "tie" })));
    const listed = (await schedule(carol)).cards.filter((c) => same.some((g) => g.id === c.id)).map((c) => c.id);
    expect(listed).toEqual(same.map((g) => g.id).sort());
    await expectAgreement(carol);
  });
});

describe("mutations show up at once (NFR-07)", () => {
  it("leaving removes a joined game immediately; the host's card shows the freed spot", async () => {
    const g = await host(alice, 5, { maxPlayers: 2, label: "leave" });
    await join(dave, g.id);
    expect((await schedule(dave)).cards.find((c) => c.id === g.id)).toMatchObject({ isOrganizer: false, status: "full", spotsLeft: 0, participantCount: 2 });
    expect((await schedule(alice)).cards.find((c) => c.id === g.id)).toMatchObject({ status: "full" });

    expect(await leave(dave, g.id)).toMatchObject({ kind: "left" });
    expect(await ids(dave)).not.toContain(g.id);
    expect((await schedule(alice)).cards.find((c) => c.id === g.id)).toMatchObject({ isOrganizer: true, status: "open", spotsLeft: 1, participantCount: 1 });
    // The organizer can't leave, so a hosted game never drops out this way.
    expect(await leave(alice, g.id)).toMatchObject({ kind: "forbidden" });
    expect(await ids(alice)).toContain(g.id);
    await expectAgreement(alice);
    await expectAgreement(dave);
  });

  it("an edited start time moves the game for the host and every player", async () => {
    const early = await host(dave, 3, { label: "edit early" });
    const moving = await host(dave, 4, { label: "edit moving" });
    await join(carol, moving.id);
    const before = await ids(dave);
    expect(before.indexOf(early.id)).toBeLessThan(before.indexOf(moving.id));

    const edited = await createGameRepository(dave.db).updateGame(
      moving.id,
      gameInput({ title: moving.title, localDate: campusDate(2), localTime: "09:15", maxPlayers: 10 }),
      moving.version,
    );
    expect(edited.startsAt).not.toBe(moving.startsAt);
    const after = await schedule(dave);
    expect(after.cards.map((c) => c.id).indexOf(moving.id)).toBeLessThan(after.cards.map((c) => c.id).indexOf(early.id));
    expect(after.cards.find((c) => c.id === moving.id)!.startsAt).toBe(edited.startsAt);
    expect((await schedule(carol)).cards.find((c) => c.id === moving.id)!.startsAt).toBe(edited.startsAt);
    await expectAgreement(dave);
    await expectAgreement(carol);
  });

  it("started and removed games leave everyone's My Games; started ones stay readable by link", async () => {
    const started = await host(bob, 3, { label: "started" });
    const removed = await host(bob, 3, { label: "removed" });
    await Promise.all([join(carol, started.id), join(carol, removed.id)]);
    expect(await ids(carol)).toEqual(expect.arrayContaining([started.id, removed.id]));

    await privileged.shiftGameStart(started.id, "-1 minute");
    await privileged.removeGame(removed.id, alice.id);
    for (const s of [bob, carol]) {
      const own = await schedule(s);
      expect(own.cards.map((c) => c.id)).not.toContain(started.id);
      expect(own.cards.map((c) => c.id)).not.toContain(removed.id);
      expect((await schedule(s, "hosting")).cards.map((c) => c.id)).not.toContain(started.id);
    }
    expect(await createGameRepository(carol.db).getGame(started.id)).toMatchObject({ status: "past", viewer: { isMember: true } });
    await expect(createGameRepository(bob.db).getGame(removed.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expectAgreement(bob);
    await expectAgreement(carol);
  });

  it("a game about to start is listed until the database clock passes its start", async () => {
    const soon = await host(dave, 3, { label: "soon" });
    await privileged.shiftGameStart(soon.id, "3 seconds");
    expect(await ids(dave)).toContain(soon.id);
    await new Promise((r) => setTimeout(r, 3_500));
    expect(await ids(dave)).not.toContain(soon.id);
  });
});

describe("paging (contracts: same bounded pagination as discovery)", () => {
  it("Later/Earlier pages cover the whole schedule once, in order, in both views", async () => {
    const pager = await createStudent("mg-pager");
    const other = await createStudent("mg-pager-host");
    const hosted = [];
    for (let d = 2; d <= 6; d++) hosted.push(await host(pager, d, { label: "page" }));
    const joined = [await host(other, 3, { time: "12:00", label: "page" }), await host(other, 5, { time: "12:00", label: "page" })];
    for (const g of joined) await join(pager, g.id);

    const all = await expectedSchedule(pager);
    expect(all).toHaveLength(7);
    const paged = await schedule(pager, "upcoming", 3);
    expect(paged.pages).toBe(3);
    expect(paged.cards.map((c) => c.id)).toEqual(all);
    const hostPaged = await schedule(pager, "hosting", 2);
    expect(hostPaged.cards.map((c) => c.id)).toEqual(hosted.map((g) => g.id));
    expect(hostPaged.pages).toBe(3);

    // Earlier games from the last page returns the page before it.
    const repo = createMyGamesRepository(pager.db);
    const p1 = await loadMyGames(repo, "upcoming", null, 3);
    if (!p1.ok) throw new Error("p1");
    const p2 = await loadMyGames(repo, "upcoming", p1.page.nextCursor, 3);
    if (!p2.ok) throw new Error("p2");
    expect(p2.page.prevCursor).not.toBeNull();
    const back = await loadMyGames(repo, "upcoming", p2.page.prevCursor, 3);
    if (!back.ok) throw new Error("back");
    expect(back.page.items.map((c) => c.id)).toEqual(p1.page.items.map((c) => c.id));
    expect(back.page.prevCursor).toBeNull();

    // A cursor made for Upcoming isn't honoured in Hosting.
    const crossed = await loadMyGames(repo, "hosting", p1.page.nextCursor, 3);
    expect(crossed).toMatchObject({ ok: true, cursorReset: true, page: { isFirstPage: true } });
    // A forged cursor only moves within the caller's own schedule.
    const forged = encodeCursor({ direction: "next", startsAt: "2000-01-01T00:00:00+00:00", id: "00000000-0000-4000-8000-000000000000", fingerprint: myGamesFingerprint("upcoming") });
    const fromStart = await loadMyGames(repo, "upcoming", forged, 50);
    if (!fromStart.ok) throw new Error("forged");
    expect(fromStart.page.items.map((c) => c.id)).toEqual(all);
  });
});

describe("authorization and isolation (NFR-06)", () => {
  it("visitors are signed out; nothing is returned", async () => {
    expect(await loadMyGames(createMyGamesRepository(anon()), "upcoming", null)).toMatchObject({ ok: false, kind: "signed_out", code: "UNAUTHENTICATED" });
    const { data, error } = await anon().rpc("list_my_games", {});
    expect(data).toBeNull();
    expect(error?.code).toBe("42501");
  });

  it("there is no way to name another student; each student only ever gets their own schedule", async () => {
    const { error } = await carol.db.rpc("list_my_games" as never, { p_user_id: alice.id } as never);
    expect(codeOf(error)).toBe("PGRST202");
    for (const s of [alice, bob, carol, dave]) {
      for (const card of (await schedule(s)).cards) {
        const { rows } = await privileged.query(
          "select 1 from public.games g where g.id = $1 and (g.organizer_id = $2 or exists (select 1 from public.participations p where p.game_id = g.id and p.user_id = $2))",
          [card.id, s.id],
        );
        expect(rows, `${s.email} sees ${card.title}`).toHaveLength(1);
      }
    }
    expect(await ids(alice)).not.toEqual(await ids(bob));
  });

  it("only signed-in students can execute it; no API role reads other students' memberships", async () => {
    const { rows } = await privileged.query<{ role: string; can: boolean }>(
      `select r as role, has_function_privilege(r, 'public.list_my_games(text, integer, timestamptz, uuid, text)', 'execute') as can
         from unnest(array['anon', 'authenticated', 'service_role']) as r`,
    );
    expect(Object.fromEntries(rows.map((r) => [r.role, r.can]))).toEqual({ anon: false, authenticated: true, service_role: false });
    const { data } = await bob.db.from("participations").select("user_id");
    expect(new Set((data ?? []).map((r) => r.user_id))).toEqual(new Set([bob.id]));
  });

  it("accounts that became ineligible (unconfirmed, banned) are refused with a still-valid token", async () => {
    const [unconfirmed, banned] = await Promise.all([createStudent("mg-unconfirmed"), createStudent("mg-banned")]);
    await host(banned, 3, { label: "banned host" });
    await privileged.query("update auth.users set email_confirmed_at = null where id = $1", [unconfirmed.id]);
    await privileged.authAdmin().updateUserById(banned.id, { ban_duration: "24h" });
    for (const s of [unconfirmed, banned]) {
      expect(await loadMyGames(createMyGamesRepository(s.db), "upcoming", null)).toMatchObject({ ok: false, kind: "forbidden", code: "FORBIDDEN" });
    }
  });

  it("refuses malformed options instead of guessing", async () => {
    const call = (args: Record<string, unknown>) => alice.db.rpc("list_my_games", args as never);
    const cases: [Record<string, unknown>, string][] = [
      [{ p_view: "everyone" }, "view"],
      [{ p_limit: 0 }, "limit"],
      [{ p_limit: 51 }, "limit"],
      [{ p_cursor_id: "00000000-0000-4000-8000-000000000000" }, "cursor"],
      [{ p_direction: "sideways" }, "cursor"],
    ];
    for (const [args, field] of cases) {
      const { error } = await call(args);
      expect(error?.message).toBe("VALIDATION");
      expect(Object.keys(JSON.parse(error!.hint!))).toContain(field);
    }
  });
});
