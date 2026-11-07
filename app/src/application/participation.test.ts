import { describe, expect, it, vi } from "vitest";
import type { ParticipationResult } from "./dto";
import { AppError, type ErrorCode } from "./errors";
import { UNCERTAIN_JOIN_MESSAGE, UNCERTAIN_LEAVE_MESSAGE, changeParticipation, isDefinite } from "./participation";
import type { ParticipationRepository } from "./ports";

/** Outcome mapping only. Real join/leave behaviour, locking and races are in tests/db/participation.test.ts. */

const GAME_ID = "11111111-1111-4111-8111-111111111111";

function result(overrides: Partial<ParticipationResult> = {}): ParticipationResult {
  return { gameId: GAME_ID, isMember: true, changed: true, participantCount: 3, maxPlayers: 4, spotsLeft: 1, status: "open", ...overrides };
}

function repo(impl: Partial<ParticipationRepository>): ParticipationRepository {
  return {
    joinGame: vi.fn(async () => {
      throw new Error("joinGame not expected");
    }),
    leaveGame: vi.fn(async () => {
      throw new Error("leaveGame not expected");
    }),
    ...impl,
  };
}

const failing = (code: ErrorCode, message = "db text") => async () => {
  throw new AppError(code, message);
};

describe("changeParticipation: join", () => {
  it("reports a committed join with the committed counts", async () => {
    const r = repo({ joinGame: vi.fn(async () => result({ participantCount: 4, spotsLeft: 0, status: "full" })) });
    const out = await changeParticipation(r, "join", GAME_ID);
    expect(r.joinGame).toHaveBeenCalledWith(GAME_ID);
    expect(r.leaveGame).not.toHaveBeenCalled();
    expect(out).toMatchObject({ ok: true, kind: "joined", title: "You're in", result: { participantCount: 4, spotsLeft: 0 } });
    expect(out.message).toBe("You're on the player list (4 of 4 players). No spots are left.");
  });

  it("uses singular and plural spot wording", async () => {
    expect((await changeParticipation(repo({ joinGame: async () => result({ spotsLeft: 1 }) }), "join", GAME_ID)).message).toContain("1 spot left.");
    expect((await changeParticipation(repo({ joinGame: async () => result({ spotsLeft: 5 }) }), "join", GAME_ID)).message).toContain("5 spots left.");
  });

  it("an idempotent retry (already a member) is a success that changed nothing", async () => {
    const out = await changeParticipation(repo({ joinGame: async () => result({ changed: false }) }), "join", GAME_ID);
    expect(out).toMatchObject({ ok: true, kind: "already_joined", title: "You're already on the player list" });
  });

  it.each([
    ["FULL", "full", "This game is full"],
    ["STARTED", "started", "This game has started"],
    ["NOT_FOUND", "unavailable", "This game isn't available"],
    ["UNAUTHENTICATED", "signed_out", "You're signed out"],
    ["FORBIDDEN", "forbidden", "You can't join this game"],
  ] as const)("%s becomes a definite %s outcome", async (code, kind, title) => {
    const out = await changeParticipation(repo({ joinGame: failing(code) }), "join", GAME_ID);
    expect(out).toMatchObject({ ok: false, kind, code, title });
    expect(isDefinite(out)).toBe(true);
  });

  it("FORBIDDEN keeps the database's reason (unconfirmed account, missing profile)", async () => {
    const out = await changeParticipation(repo({ joinGame: failing("FORBIDDEN", "Confirm your @cpp.edu email address to continue.") }), "join", GAME_ID);
    expect(out.message).toBe("Confirm your @cpp.edu email address to continue.");
  });

  it("a started game says nothing changed", async () => {
    const out = await changeParticipation(repo({ joinGame: failing("STARTED") }), "join", GAME_ID);
    expect(out.message).toBe("Joining and leaving stop at the start time, so nothing changed.");
  });

  it.each(["UNAVAILABLE", "INTERNAL", "RATE_LIMITED", "VALIDATION"] as const)("%s is uncertain and asks for a safe retry", async (code) => {
    const out = await changeParticipation(repo({ joinGame: failing(code) }), "join", GAME_ID);
    expect(out).toMatchObject({ ok: false, kind: "uncertain", code, title: "Join not confirmed", message: UNCERTAIN_JOIN_MESSAGE });
    expect(isDefinite(out)).toBe(false);
  });

  it("a non-AppError throw (lost response) is uncertain, never a success", async () => {
    const out = await changeParticipation(
      repo({
        joinGame: async () => {
          throw new TypeError("fetch failed");
        },
      }),
      "join",
      GAME_ID,
    );
    expect(out).toMatchObject({ ok: false, kind: "uncertain", code: "INTERNAL" });
  });
});

describe("changeParticipation: leave", () => {
  it("reports a committed leave", async () => {
    const r = repo({ leaveGame: vi.fn(async () => result({ isMember: false, participantCount: 2, spotsLeft: 2 })) });
    const out = await changeParticipation(r, "leave", GAME_ID);
    expect(r.leaveGame).toHaveBeenCalledWith(GAME_ID);
    expect(r.joinGame).not.toHaveBeenCalled();
    expect(out).toMatchObject({ ok: true, kind: "left", title: "You left this game" });
    expect(out.message).toBe("Your spot is open for someone else (2 of 4 players). You can join again while spots are left.");
  });

  it("leaving when not a member is an unchanged success", async () => {
    const out = await changeParticipation(repo({ leaveGame: async () => result({ isMember: false, changed: false }) }), "leave", GAME_ID);
    expect(out).toMatchObject({ ok: true, kind: "not_member", title: "You weren't on the player list" });
  });

  it("the organizer's refusal keeps the database's reason", async () => {
    const out = await changeParticipation(repo({ leaveGame: failing("FORBIDDEN", "The organizer cannot leave their own game.") }), "leave", GAME_ID);
    expect(out).toMatchObject({ ok: false, kind: "forbidden", title: "You can't leave this game", message: "The organizer cannot leave their own game." });
  });

  it("a started game keeps the student on the list", async () => {
    const out = await changeParticipation(repo({ leaveGame: failing("STARTED") }), "leave", GAME_ID);
    expect(out.message).toBe("Joining and leaving stop at the start time, so nothing changed and you're still on the player list.");
  });

  it("a transient failure is uncertain", async () => {
    const out = await changeParticipation(repo({ leaveGame: failing("UNAVAILABLE") }), "leave", GAME_ID);
    expect(out).toMatchObject({ ok: false, kind: "uncertain", title: "Leave not confirmed", message: UNCERTAIN_LEAVE_MESSAGE });
  });
});
