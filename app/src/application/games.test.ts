import { describe, expect, it, vi } from "vitest";
import type { GameDetail } from "./dto";
import { AppError } from "./errors";
import { UNCERTAIN_CREATE_MESSAGE, UNCERTAIN_EDIT_MESSAGE, createGame, gameToFormValues, loadGameForEdit, updateGame } from "./games";
import type { GameRepository } from "./ports";
import type { GameFormValues } from "@/domain/game-rules";

/** Use-case logic only. Real create/edit behaviour against the database is in tests/db/game-management.test.ts. */

const NOW = new Date("2026-11-06T20:00:00Z");
const GAME_ID = "11111111-1111-4111-8111-111111111111";
const REQUEST_ID = "22222222-2222-4222-8222-222222222222";

const values: GameFormValues = {
  title: "Friday volleyball",
  sport: "volleyball",
  description: "Bring water.",
  localDate: "2026-11-07",
  localTime: "16:00",
  utcOffset: "",
  location: "bric",
  skillLevel: "intermediate",
  atmosphere: "casual",
  maxPlayers: "8",
};

function detail(overrides: Partial<GameDetail> = {}): GameDetail {
  return {
    id: GAME_ID,
    title: "Friday volleyball",
    sport: "volleyball",
    description: "Bring water.",
    startsAt: "2026-11-08T00:00:00.000Z",
    location: "bric",
    skillLevel: "intermediate",
    atmosphere: "casual",
    maxPlayers: 8,
    participantCount: 1,
    spotsLeft: 7,
    status: "open",
    createdAt: "2026-11-06T19:00:00.000Z",
    updatedAt: "2026-11-06T19:00:00.000Z",
    isUpdated: false,
    version: "2026-11-06T19:00:00.123456+00:00",
    viewer: { isOrganizer: true, isMember: true },
    organizer: { id: "o", displayName: "Org", avatarPath: null },
    participants: [],
    ...overrides,
  };
}

function repo(overrides: Partial<GameRepository> = {}): GameRepository {
  return {
    getGame: vi.fn(async () => detail()),
    createGame: vi.fn(async () => detail()),
    updateGame: vi.fn(async () => detail({ version: "v2" })),
    ...overrides,
  };
}

const now = () => NOW;

describe("createGame", () => {
  it("validates before calling the database and keeps the input", async () => {
    const r = repo();
    const result = await createGame({ repo: r, now, newRequestId: () => "new" }, { ...values, title: "" }, REQUEST_ID);
    expect(result).toMatchObject({ ok: false, code: "VALIDATION", fieldErrors: { title: ["Enter a title."] }, values: { title: "" }, requestId: REQUEST_ID });
    expect(r.createGame).not.toHaveBeenCalled();
  });

  it("sends normalized input with the request id and returns the committed game id", async () => {
    const r = repo();
    const result = await createGame({ repo: r, now, newRequestId: () => "new" }, { ...values, title: "  Friday volleyball  " }, REQUEST_ID);
    expect(result).toEqual({ ok: true, gameId: GAME_ID, message: "Game published." });
    expect(r.createGame).toHaveBeenCalledWith(expect.objectContaining({ title: "Friday volleyball", maxPlayers: 8, utcOffset: null }), REQUEST_ID);
  });

  it("keeps the same request id after an uncertain failure, so a retry can't publish twice", async () => {
    const r = repo({ createGame: vi.fn(async () => Promise.reject(new AppError("UNAVAILABLE", "down"))) });
    const result = await createGame({ repo: r, now, newRequestId: () => "new" }, values, REQUEST_ID);
    expect(result).toMatchObject({ ok: false, code: "UNAVAILABLE", message: UNCERTAIN_CREATE_MESSAGE, requestId: REQUEST_ID, values });
    const unknown = await createGame({ repo: repo({ createGame: vi.fn(async () => Promise.reject(new Error("boom"))) }), now, newRequestId: () => "new" }, values, REQUEST_ID);
    expect(unknown).toMatchObject({ ok: false, code: "INTERNAL", requestId: REQUEST_ID });
  });

  it("rotates the request id only after IDEMPOTENCY_CONFLICT", async () => {
    const r = repo({ createGame: vi.fn(async () => Promise.reject(new AppError("IDEMPOTENCY_CONFLICT", "used"))) });
    const result = await createGame({ repo: r, now, newRequestId: () => "fresh-id" }, values, REQUEST_ID);
    expect(result).toMatchObject({ ok: false, code: "IDEMPOTENCY_CONFLICT", requestId: "fresh-id", values });
  });

  it("passes database field errors and other refusals through", async () => {
    const v = repo({ createGame: vi.fn(async () => Promise.reject(new AppError("VALIDATION", "Some game details need attention.", { localTime: ["Choose a time in the future."] }))) });
    expect(await createGame({ repo: v, now, newRequestId: () => "n" }, values, REQUEST_ID)).toMatchObject({
      ok: false,
      code: "VALIDATION",
      fieldErrors: { localTime: ["Choose a time in the future."] },
    });
    const u = repo({ createGame: vi.fn(async () => Promise.reject(new AppError("UNAUTHENTICATED", "Sign in to continue."))) });
    expect(await createGame({ repo: u, now, newRequestId: () => "n" }, values, REQUEST_ID)).toMatchObject({ ok: false, code: "UNAUTHENTICATED", message: "Sign in to continue." });
  });
});

describe("updateGame", () => {
  it("saves with the expected version", async () => {
    const r = repo();
    expect(await updateGame({ repo: r, now }, GAME_ID, values, "v1")).toEqual({ ok: true, gameId: GAME_ID, message: "Changes saved." });
    expect(r.updateGame).toHaveBeenCalledWith(GAME_ID, expect.objectContaining({ title: "Friday volleyball" }), "v1");
  });

  it("reports an unchanged save (the version didn't move)", async () => {
    const r = repo({ updateGame: vi.fn(async () => detail({ version: "v1" })) });
    expect(await updateGame({ repo: r, now }, GAME_ID, values, "v1")).toMatchObject({ ok: true, unchanged: true });
  });

  it("refuses a missing version token without calling the database", async () => {
    const r = repo();
    expect(await updateGame({ repo: r, now }, GAME_ID, values, "")).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect(r.updateGame).not.toHaveBeenCalled();
  });

  it("on VERSION_CONFLICT returns the latest saved details and version, never overwriting", async () => {
    const latest = detail({ title: "Changed elsewhere", maxPlayers: 12, version: "v9" });
    const r = repo({ updateGame: vi.fn(async () => Promise.reject(new AppError("VERSION_CONFLICT", "stale"))), getGame: vi.fn(async () => latest) });
    const result = await updateGame({ repo: r, now }, GAME_ID, values, "v1");
    expect(result).toMatchObject({ ok: false, code: "VERSION_CONFLICT", values, latest: { version: "v9", values: { title: "Changed elsewhere", maxPlayers: "12" } } });
    expect(r.updateGame).toHaveBeenCalledTimes(1);
  });

  it("still reports the conflict when the latest details can't be loaded", async () => {
    const r = repo({
      updateGame: vi.fn(async () => Promise.reject(new AppError("VERSION_CONFLICT", "stale"))),
      getGame: vi.fn(async () => Promise.reject(new AppError("UNAVAILABLE", "down"))),
    });
    const result = await updateGame({ repo: r, now }, GAME_ID, values, "v1");
    expect(result).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect(!result.ok && result.latest).toBeUndefined();
  });

  it("maps refusals and uncertain failures", async () => {
    const forbidden = repo({ updateGame: vi.fn(async () => Promise.reject(new AppError("FORBIDDEN", "Only the organizer can edit this game."))) });
    expect(await updateGame({ repo: forbidden, now }, GAME_ID, values, "v1")).toMatchObject({ ok: false, code: "FORBIDDEN", message: "Only the organizer can edit this game." });
    const down = repo({ updateGame: vi.fn(async () => Promise.reject(new AppError("UNAVAILABLE", "x"))) });
    expect(await updateGame({ repo: down, now }, GAME_ID, values, "v1")).toMatchObject({ ok: false, message: UNCERTAIN_EDIT_MESSAGE, values });
    const capacity = repo({ updateGame: vi.fn(async () => Promise.reject(new AppError("VALIDATION", "x", { maxPlayers: ["Must be at least 3 (current players)."] }))) });
    expect(await updateGame({ repo: capacity, now }, GAME_ID, values, "v1")).toMatchObject({ fieldErrors: { maxPlayers: ["Must be at least 3 (current players)."] } });
  });

  it("validates locally first", async () => {
    const r = repo();
    expect(await updateGame({ repo: r, now }, GAME_ID, { ...values, maxPlayers: "40" }, "v1")).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(r.updateGame).not.toHaveBeenCalled();
  });
});

describe("loadGameForEdit", () => {
  it("gives the form only to the organizer of a game that hasn't started", async () => {
    expect(await loadGameForEdit(repo(), GAME_ID)).toMatchObject({ kind: "editable", values: { title: "Friday volleyball", localDate: "2026-11-07", localTime: "16:00" } });
    expect(await loadGameForEdit(repo({ getGame: vi.fn(async () => detail({ viewer: { isOrganizer: false, isMember: true } })) }), GAME_ID)).toMatchObject({ kind: "forbidden" });
    expect(await loadGameForEdit(repo({ getGame: vi.fn(async () => detail({ viewer: null })) }), GAME_ID)).toMatchObject({ kind: "forbidden" });
    expect(await loadGameForEdit(repo({ getGame: vi.fn(async () => detail({ status: "past" })) }), GAME_ID)).toMatchObject({ kind: "started" });
  });

  it("treats missing games and load failures separately", async () => {
    expect(await loadGameForEdit(repo({ getGame: vi.fn(async () => Promise.reject(new AppError("NOT_FOUND", "x"))) }), GAME_ID)).toEqual({ kind: "not_found" });
    expect(await loadGameForEdit(repo({ getGame: vi.fn(async () => Promise.reject(new Error("x"))) }), GAME_ID)).toMatchObject({ kind: "error" });
  });

  it("prefills campus time, including the offset for the repeated fall-back hour", () => {
    expect(gameToFormValues(detail({ startsAt: "2027-11-07T09:30:00.000Z" }))).toMatchObject({ localDate: "2027-11-07", localTime: "01:30", utcOffset: "-08:00" });
  });
});
