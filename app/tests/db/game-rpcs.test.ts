import { beforeAll, describe, expect, it } from "vitest";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { createMessageRepository } from "@/data/message-repository";
import { campusDate, codeOf, createStudent, gameInput, newRequestId, privileged, rawPayload, type Student } from "./helpers";

let a: Student;
let b: Student;
let c: Student;

beforeAll(async () => {
  [a, b, c] = await Promise.all([createStudent("rpc-a", { displayName: "Organizer A" }), createStudent("rpc-b"), createStudent("rpc-c")]);
});

/** Next date (from today, campus time) whose local wall time `time` is ambiguous/nonexistent. */
function nextDstDate(kind: "fall" | "spring"): string {
  // First Sunday of November (fall back) / second Sunday of March (spring forward), next occurrence.
  const now = new Date();
  for (let year = now.getUTCFullYear(); year < now.getUTCFullYear() + 3; year++) {
    const month = kind === "fall" ? 10 : 2;
    const first = new Date(Date.UTC(year, month, 1));
    const firstSunday = 1 + ((7 - first.getUTCDay()) % 7);
    const day = kind === "fall" ? firstSunday : firstSunday + 7;
    const candidate = new Date(Date.UTC(year, month, day, 20));
    if (candidate.getTime() > now.getTime() + 86_400_000) {
      return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  throw new Error("no DST date found");
}

describe("create_game", () => {
  it("atomically creates the game with the organizer as its first participant", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ title: "  Sunset hoops  ", maxPlayers: 6 }), newRequestId());
    expect(game.title).toBe("Sunset hoops");
    expect(game.participantCount).toBe(1);
    expect(game.spotsLeft).toBe(5);
    expect(game.status).toBe("open");
    expect(game.isUpdated).toBe(false);
    expect(game.viewer).toEqual({ isOrganizer: true, isMember: true });
    expect(game.participants?.map((p) => p.id)).toEqual([a.id]);
    const { rows } = await privileged.query("select organizer_id, status from public.games where id = $1", [game.id]);
    expect(rows).toEqual([{ organizer_id: a.id, status: "active" }]);
  });

  it("stores campus time as UTC (D04)", async () => {
    const date = campusDate(5);
    const game = await createGameRepository(a.db).createGame(gameInput({ localDate: date, localTime: "18:30" }), newRequestId());
    const shown = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(game.startsAt));
    expect(shown).toBe(`${date}, 18:30`);
  });

  it("is idempotent per request id and rejects reuse with a different payload", async () => {
    const repo = createGameRepository(a.db);
    const requestId = newRequestId();
    const first = await repo.createGame(gameInput({ title: "Retry me" }), requestId);
    const retry = await repo.createGame(gameInput({ title: "Retry me" }), requestId);
    expect(retry.id).toBe(first.id);
    await expect(repo.createGame(gameInput({ title: "Different" }), requestId)).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    const { rows } = await privileged.query("select count(*)::int as n from public.games where create_request_id = $1", [requestId]);
    expect(rows[0].n).toBe(1);
    // Another organizer may use the same request id independently.
    const other = await createGameRepository(b.db).createGame(gameInput({ title: "Retry me" }), requestId);
    expect(other.id).not.toBe(first.id);
  });

  it("returns field errors for invalid input and writes nothing", async () => {
    const before = await privileged.query("select count(*)::int as n from public.games where organizer_id = $1", [c.id]);
    const res = await c.db.rpc("create_game", {
      p_input: rawPayload({ title: "  ", description: "", sport: "curling", location: "moon", skill_level: "pro", max_players: 31, local_date: "2026-02-30", local_time: "25:00", extra: true }),
      p_request_id: newRequestId(),
    });
    expect(codeOf(res.error)).toBe("VALIDATION");
    const fields = JSON.parse(res.error!.hint);
    expect(Object.keys(fields).sort()).toEqual(["description", "extra", "local_date", "local_time", "location", "max_players", "skill_level", "sport", "title"]);
    const after = await privileged.query("select count(*)::int as n from public.games where organizer_id = $1", [c.id]);
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it.each([
    ["capacity below 2", { max_players: 1 }, "max_players"],
    ["fractional capacity", { max_players: 4.5 }, "max_players"],
    ["capacity as text", { max_players: "10" }, "max_players"],
    ["title too long", { title: "x".repeat(121) }, "title"],
    ["description too long", { description: "x".repeat(2001) }, "description"],
    ["sport not offered at location (A07)", { sport: "tennis", location: "bric" }, "sport"],
    ["wrong timezone", { timezone: "UTC" }, "timezone"],
    ["time in the past", { local_date: campusDate(-1) }, "local_time"],
    ["bad offset", { utc_offset: "+05:30" }, "utc_offset"],
  ])("rejects %s", async (_name, patch, field) => {
    const res = await c.db.rpc("create_game", { p_input: rawPayload(patch), p_request_id: newRequestId() });
    expect(codeOf(res.error)).toBe("VALIDATION");
    expect(Object.keys(JSON.parse(res.error!.hint))).toContain(field);
  });

  it("D04: rejects a nonexistent spring-forward time and requires an offset for the repeated fall-back hour", async () => {
    const repo = createGameRepository(c.db);
    await expect(repo.createGame(gameInput({ localDate: nextDstDate("spring"), localTime: "02:30" }), newRequestId())).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { localTime: [expect.stringMatching(/does not exist/)] },
    });
    const fall = nextDstDate("fall");
    await expect(repo.createGame(gameInput({ localDate: fall, localTime: "01:30" }), newRequestId())).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { utcOffset: [expect.stringMatching(/twice/)] },
    });
    const pdt = await repo.createGame(gameInput({ localDate: fall, localTime: "01:30", utcOffset: "-07:00" }), newRequestId());
    const pst = await repo.createGame(gameInput({ localDate: fall, localTime: "01:30", utcOffset: "-08:00" }), newRequestId());
    expect(new Date(pst.startsAt).getTime() - new Date(pdt.startsAt).getTime()).toBe(3_600_000);
  });
});

describe("update_game", () => {
  it("lets the organizer edit with the current version and marks the game Updated (A06)", async () => {
    const repo = createGameRepository(a.db);
    const game = await repo.createGame(gameInput({ title: "Before edit" }), newRequestId());
    const unchanged = await repo.updateGame(game.id, gameInput({ title: "Before edit", localDate: campusDate(3) }), game.version);
    expect(unchanged.isUpdated).toBe(false); // no editable field changed → no "Updated" note
    const edited = await repo.updateGame(game.id, gameInput({ title: "After edit", sport: "volleyball", maxPlayers: 12 }), unchanged.version);
    expect(edited.title).toBe("After edit");
    expect(edited.sport).toBe("volleyball");
    expect(edited.isUpdated).toBe(true);
    expect(edited.version).not.toBe(game.version);
  });

  it("returns VERSION_CONFLICT for a stale version", async () => {
    const repo = createGameRepository(a.db);
    const game = await repo.createGame(gameInput(), newRequestId());
    await repo.updateGame(game.id, gameInput({ title: "First edit" }), game.version);
    await expect(repo.updateGame(game.id, gameInput({ title: "Stale edit" }), game.version)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("rejects capacity below current attendance", async () => {
    const repo = createGameRepository(a.db);
    const game = await repo.createGame(gameInput({ maxPlayers: 5 }), newRequestId());
    await createParticipationRepository(b.db).joinGame(game.id);
    await createParticipationRepository(c.db).joinGame(game.id);
    await expect(repo.updateGame(game.id, gameInput({ maxPlayers: 2 }), game.version)).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { maxPlayers: [expect.stringMatching(/at least 3/)] },
    });
    const ok = await repo.updateGame(game.id, gameInput({ maxPlayers: 3 }), game.version);
    expect(ok.status).toBe("full");
  });

  it("rejects edits after the game started", async () => {
    const repo = createGameRepository(a.db);
    const game = await repo.createGame(gameInput(), newRequestId());
    await privileged.shiftGameStart(game.id, "-1 minute");
    const fresh = await repo.getGame(game.id);
    expect(fresh.status).toBe("past");
    await expect(repo.updateGame(game.id, gameInput(), fresh.version)).rejects.toMatchObject({ code: "STARTED" });
  });

  it("rejects moving an upcoming game into the past", async () => {
    const repo = createGameRepository(a.db);
    const game = await repo.createGame(gameInput(), newRequestId());
    await expect(repo.updateGame(game.id, gameInput({ localDate: campusDate(-2) }), game.version)).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("join_game / leave_game", () => {
  it("joins, retries unchanged, leaves, and leave retries unchanged", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ maxPlayers: 3 }), newRequestId());
    const p = createParticipationRepository(b.db);
    const joined = await p.joinGame(game.id);
    expect(joined).toMatchObject({ isMember: true, changed: true, participantCount: 2, spotsLeft: 1, status: "open" });
    const again = await p.joinGame(game.id);
    expect(again).toMatchObject({ isMember: true, changed: false, participantCount: 2 });
    const left = await p.leaveGame(game.id);
    expect(left).toMatchObject({ isMember: false, changed: true, participantCount: 1 });
    const leftAgain = await p.leaveGame(game.id);
    expect(leftAgain).toMatchObject({ isMember: false, changed: false, participantCount: 1 });
  });

  it("returns FULL when no spots are left, and the member list/count agree", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ maxPlayers: 2 }), newRequestId());
    await createParticipationRepository(b.db).joinGame(game.id);
    await expect(createParticipationRepository(c.db).joinGame(game.id)).rejects.toMatchObject({ code: "FULL" });
    const detail = await createGameRepository(c.db).getGame(game.id);
    expect(detail.status).toBe("full");
    expect(detail.participants).toHaveLength(detail.participantCount);
    expect(await privileged.participantCount(game.id)).toBe(2);
  });

  it("the organizer cannot leave their own game", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput(), newRequestId());
    await expect(createParticipationRepository(a.db).leaveGame(game.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await privileged.participantCount(game.id)).toBe(1);
  });

  it("join and leave stop at the start time (STARTED)", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput(), newRequestId());
    await createParticipationRepository(b.db).joinGame(game.id);
    await privileged.shiftGameStart(game.id, "-5 seconds");
    await expect(createParticipationRepository(c.db).joinGame(game.id)).rejects.toMatchObject({ code: "STARTED" });
    await expect(createParticipationRepository(b.db).leaveGame(game.id)).rejects.toMatchObject({ code: "STARTED" });
    // Past games stay readable by direct link (D05).
    const detail = await createGameRepository(b.db).getGame(game.id);
    expect(detail.status).toBe("past");
    expect(detail.viewer?.isMember).toBe(true);
  });
});

describe("game-room messaging", () => {
  it("persists an exchange for participants and makes retry idempotent", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ title: "Message room", maxPlayers: 4 }), newRequestId());
    await createParticipationRepository(b.db).joinGame(game.id);
    const organizer = createMessageRepository(a.db);
    const participant = createMessageRepository(b.db);
    const requestId = newRequestId();

    const first = await organizer.sendMessage(game.id, "  Bring water.  ", requestId);
    const retry = await organizer.sendMessage(game.id, "Bring water.", requestId);
    expect(first).toMatchObject({ gameId: game.id, body: "Bring water.", unchanged: false });
    expect(retry).toMatchObject({ id: first.id, unchanged: true });
    await participant.sendMessage(game.id, "I will bring a ball.", newRequestId());

    const page = await organizer.listMessages(game.id);
    expect(page.items.map((message) => message.body)).toEqual(["Bring water.", "I will bring a ball."]);
    expect(page.items.every((message) => message.author.id)).toBe(true);
  });

  it("does not disclose message history to a nonparticipant and stops posting after leave", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ title: "Private room" }), newRequestId());
    const organizer = createMessageRepository(a.db);
    await organizer.sendMessage(game.id, "Private text", newRequestId());
    await expect(createMessageRepository(c.db).listMessages(game.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await createParticipationRepository(b.db).joinGame(game.id);
    await createParticipationRepository(b.db).leaveGame(game.id);
    await expect(createMessageRepository(b.db).listMessages(game.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createMessageRepository(b.db).sendMessage(game.id, "after leaving", newRequestId())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("stores HTML-looking message text as data rather than markup", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ title: "Escaping room" }), newRequestId());
    const body = '<img src=x onerror="alert(1)">';
    await createMessageRepository(a.db).sendMessage(game.id, body, newRequestId());
    const page = await createMessageRepository(a.db).listMessages(game.id);
    expect(page.items[0]?.body).toBe(body);
  });

  it("allows reading history after start but refuses new posts", async () => {
    const game = await createGameRepository(a.db).createGame(gameInput({ title: "Past room" }), newRequestId());
    const organizer = createMessageRepository(a.db);
    await organizer.sendMessage(game.id, "Before kickoff", newRequestId());
    await privileged.shiftGameStart(game.id, "-1 minute");
    expect((await organizer.listMessages(game.id)).items.map((message) => message.body)).toEqual(["Before kickoff"]);
    await expect(organizer.sendMessage(game.id, "After kickoff", newRequestId())).rejects.toMatchObject({ code: "STARTED" });
  });
});
