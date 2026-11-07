import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParticipationResult } from "@/application/dto";
import { AppError } from "@/application/errors";

/**
 * Server Action wiring only: session gate, which RPC runs, and when pages are revalidated. Real
 * sessions and RPCs are exercised by e2e/participation.spec.ts and tests/db/participation.test.ts.
 */

const viewer = vi.fn();
const revalidatePath = vi.fn();
const joinGame = vi.fn<(id: string) => Promise<ParticipationResult>>();
const leaveGame = vi.fn<(id: string) => Promise<ParticipationResult>>();
const createServerDataClient = vi.fn(async () => ({}));

vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("@/server/session", () => ({ getViewer: () => viewer() }));
vi.mock("@/data/supabase-server", () => ({ createServerDataClient: () => createServerDataClient() }));
vi.mock("@/data/game-repository", () => ({ createParticipationRepository: () => ({ joinGame, leaveGame }) }));

const { joinGameAction, leaveGameAction } = await import("./actions");

const GAME = "11111111-1111-4111-8111-111111111111";
const student = { status: "student", userId: "u1", email: "a@cpp.edu", profile: {} };
const committed: ParticipationResult = { gameId: GAME, isMember: true, changed: true, participantCount: 2, maxPlayers: 4, spotsLeft: 2, status: "open" };

beforeEach(() => {
  vi.clearAllMocks();
  viewer.mockResolvedValue(student);
  createServerDataClient.mockResolvedValue({});
});

describe("participation actions", () => {
  it("join runs join_game with only the game id and revalidates every page after a commit", async () => {
    joinGame.mockResolvedValue(committed);
    const out = await joinGameAction(GAME);
    expect(joinGame).toHaveBeenCalledWith(GAME);
    expect(leaveGame).not.toHaveBeenCalled();
    expect(out).toMatchObject({ ok: true, kind: "joined" });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("leave runs leave_game", async () => {
    leaveGame.mockResolvedValue({ ...committed, isMember: false });
    expect(await leaveGameAction(GAME)).toMatchObject({ ok: true, kind: "left" });
    expect(leaveGame).toHaveBeenCalledWith(GAME);
  });

  it("a definite refusal (full) also revalidates, so the page shows the committed state", async () => {
    joinGame.mockRejectedValue(new AppError("FULL", "This game is full."));
    expect(await joinGameAction(GAME)).toMatchObject({ ok: false, kind: "full" });
    expect(revalidatePath).toHaveBeenCalledTimes(1);
  });

  it("an uncertain result does not revalidate", async () => {
    joinGame.mockRejectedValue(new AppError("UNAVAILABLE", "down"));
    expect(await joinGameAction(GAME)).toMatchObject({ ok: false, kind: "uncertain" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("a client that can't be created is uncertain, not a crash", async () => {
    createServerDataClient.mockRejectedValue(new Error("missing config"));
    expect(await leaveGameAction(GAME)).toMatchObject({ ok: false, kind: "uncertain", title: "Leave not confirmed" });
  });

  it("signed-out and profile-missing callers never reach the database", async () => {
    viewer.mockResolvedValueOnce({ status: "visitor" });
    expect(await joinGameAction(GAME)).toMatchObject({ ok: false, kind: "signed_out", code: "UNAUTHENTICATED" });
    viewer.mockResolvedValueOnce({ status: "profile_missing", userId: "u1", email: "a@cpp.edu" });
    expect(await joinGameAction(GAME)).toMatchObject({ ok: false, kind: "forbidden", title: "Your profile isn't set up yet" });
    expect(joinGame).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("a non-string game id is passed on as an empty id (the repository answers NOT_FOUND)", async () => {
    joinGame.mockRejectedValue(new AppError("NOT_FOUND", "This game is not available."));
    expect(await joinGameAction(42 as unknown as string)).toMatchObject({ kind: "unavailable" });
    expect(joinGame).toHaveBeenCalledWith("");
  });
});
