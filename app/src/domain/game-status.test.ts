import { describe, expect, it } from "vitest";
import { deriveGameStatus, spotsRemaining } from "./game-status";

const now = new Date("2026-11-05T20:00:00Z");
const future = new Date(now.getTime() + 60 * 60 * 1000);
const pastTime = new Date(now.getTime() - 1);

describe("deriveGameStatus", () => {
  it("is open when future, active and below capacity", () => {
    expect(deriveGameStatus({ status: "active", startsAt: future, participantCount: 3, maxPlayers: 4 }, now)).toBe("open");
  });
  it("is full at capacity", () => {
    expect(deriveGameStatus({ status: "active", startsAt: future, participantCount: 4, maxPlayers: 4 }, now)).toBe("full");
  });
  it("is past when start equals now (boundary)", () => {
    expect(deriveGameStatus({ status: "active", startsAt: now, participantCount: 1, maxPlayers: 4 }, now)).toBe("past");
  });
  it("past takes precedence over full", () => {
    expect(deriveGameStatus({ status: "active", startsAt: pastTime, participantCount: 4, maxPlayers: 4 }, now)).toBe("past");
  });
  it("removed takes precedence over everything", () => {
    expect(deriveGameStatus({ status: "removed", startsAt: future, participantCount: 1, maxPlayers: 4 }, now)).toBe("removed");
  });
});

describe("spotsRemaining", () => {
  it("never goes negative", () => {
    expect(spotsRemaining(5, 4)).toBe(0);
    expect(spotsRemaining(1, 4)).toBe(3);
  });
});
