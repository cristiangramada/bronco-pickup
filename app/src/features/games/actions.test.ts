import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Server Action wiring for create/edit: session gate and page revalidation after a committed save
 * (Stage 8: My Games, discovery and details must show the saved game on the next visit). The use
 * cases are faked here; real saves are covered by tests/db and e2e/games.spec.ts.
 */

const viewer = vi.fn();
const revalidatePath = vi.fn();
const createGame = vi.fn();
const updateGame = vi.fn();
const createServerDataClient = vi.fn(async () => ({}));

vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("@/server/session", () => ({ getViewer: () => viewer() }));
vi.mock("@/data/supabase-server", () => ({ createServerDataClient: () => createServerDataClient() }));
vi.mock("@/data/game-repository", () => ({ createGameRepository: () => ({}) }));
vi.mock("@/application/games", () => ({ createGame: (...a: unknown[]) => createGame(...a), updateGame: (...a: unknown[]) => updateGame(...a) }));

const { createGameAction, updateGameAction } = await import("./actions");

const student = { status: "student", userId: "u1", email: "a@cpp.edu", profile: {} };
const form = (extra: Record<string, string> = {}) => {
  const fd = new FormData();
  fd.set("title", "Hoops");
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  viewer.mockResolvedValue(student);
  createServerDataClient.mockResolvedValue({});
});

describe("game actions", () => {
  it("a committed create or edit revalidates every page", async () => {
    createGame.mockResolvedValue({ ok: true, gameId: "g1", message: "Published" });
    expect(await createGameAction(null, form({ requestId: "r1" }))).toMatchObject({ ok: true });
    expect(createGame.mock.calls[0][2]).toBe("r1");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");

    revalidatePath.mockClear();
    updateGame.mockResolvedValue({ ok: true, gameId: "g1", message: "Saved" });
    expect(await updateGameAction(null, form({ gameId: "g1", version: "v1" }))).toMatchObject({ ok: true });
    expect(updateGame.mock.calls[0].slice(1)).toEqual(["g1", expect.objectContaining({ title: "Hoops" }), "v1"]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("a refused or failed save doesn't revalidate", async () => {
    createGame.mockResolvedValue({ ok: false, code: "VALIDATION", message: "Fix", values: {} });
    await createGameAction(null, form());
    updateGame.mockResolvedValue({ ok: false, code: "VERSION_CONFLICT", message: "Changed", values: {} });
    await updateGameAction(null, form());
    updateGame.mockRejectedValue(new Error("down"));
    expect(await updateGameAction(null, form())).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    createGame.mockRejectedValue(new Error("down"));
    expect(await createGameAction(null, form({ requestId: "r2" }))).toMatchObject({ ok: false, code: "UNAVAILABLE", requestId: "r2" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("visitors and students without a profile are stopped before any save", async () => {
    viewer.mockResolvedValue({ status: "visitor" });
    expect(await createGameAction(null, form({ requestId: "r3" }))).toMatchObject({ ok: false, code: "UNAUTHENTICATED", requestId: "r3" });
    viewer.mockResolvedValue({ status: "profile_missing", userId: "u1" });
    expect(await updateGameAction(null, form())).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(createGame).not.toHaveBeenCalled();
    expect(updateGame).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
