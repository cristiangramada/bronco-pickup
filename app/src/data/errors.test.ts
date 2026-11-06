import { describe, expect, it } from "vitest";
import { AppError } from "@/application/errors";
import { parseFieldErrors, toAppError } from "./errors";

describe("toAppError", () => {
  it("maps contract codes raised by database functions", () => {
    const err = toAppError({ code: "P0001", message: "FULL", details: "This game is full.", hint: "" }, 400);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ code: "FULL", message: "This game is full.", status: 409 });
  });

  it("carries field errors only for VALIDATION", () => {
    const hint = JSON.stringify({ title: ["Enter a title."], max_players: ["Enter a whole number from 2 to 30."] });
    expect(toAppError({ code: "P0001", message: "VALIDATION", details: "Check", hint }).fieldErrors).toEqual({
      title: ["Enter a title."],
      max_players: ["Enter a whole number from 2 to 30."],
    });
    expect(toAppError({ code: "P0001", message: "FORBIDDEN", details: "No", hint }).fieldErrors).toBeUndefined();
  });

  it("falls back to a default message when detail is empty", () => {
    expect(toAppError({ code: "P0001", message: "NOT_FOUND", details: "" }).message).toBe("This item is not available.");
  });

  it("does not trust unknown P0001 messages", () => {
    const err = toAppError({ code: "P0001", message: "relation games: secret stuff" });
    expect(err.code).toBe("INTERNAL");
    expect(err.message).not.toMatch(/secret|games/);
  });

  it("maps missing privileges by HTTP status", () => {
    expect(toAppError({ code: "42501", message: "permission denied for function join_game" }, 401).code).toBe("UNAUTHENTICATED");
    expect(toAppError({ code: "42501", message: "permission denied for table games" }, 403).code).toBe("FORBIDDEN");
  });

  it("maps JWT, integrity, rate-limit and network failures", () => {
    expect(toAppError({ code: "PGRST301", message: "JWT expired" }, 401).code).toBe("UNAUTHENTICATED");
    const integrity = toAppError({ code: "23514", message: 'new row violates check constraint "games_max_players_range"' }, 400);
    expect(integrity.code).toBe("VALIDATION");
    expect(integrity.message).not.toMatch(/games_max_players_range/);
    expect(toAppError({ code: "", message: "rate limited" }, 429).code).toBe("RATE_LIMITED");
    expect(toAppError({ code: "", message: "TypeError: fetch failed" }, 0).code).toBe("UNAVAILABLE");
    expect(toAppError({ message: "ECONNREFUSED" }).code).toBe("UNAVAILABLE");
    expect(toAppError(null).code).toBe("INTERNAL");
  });
});

describe("parseFieldErrors", () => {
  it("ignores malformed hints", () => {
    expect(parseFieldErrors(undefined)).toBeUndefined();
    expect(parseFieldErrors("not json")).toBeUndefined();
    expect(parseFieldErrors("[1,2]")).toBeUndefined();
    expect(parseFieldErrors(JSON.stringify({ a: "x", b: [1] }))).toBeUndefined();
    expect(parseFieldErrors(JSON.stringify({ a: ["ok"], b: [1] }))).toEqual({ a: ["ok"] });
  });
});
