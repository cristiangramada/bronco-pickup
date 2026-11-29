import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { normalizeMessageBody } from "./messages";

describe("normalizeMessageBody", () => {
  it("trims a valid message", () => {
    expect(normalizeMessageBody("  hello players  ")).toBe("hello players");
  });

  it.each([null, 42, {}, "", "   ", "x".repeat(2001)])("rejects invalid input", (value) => {
    expect(() => normalizeMessageBody(value)).toThrowError(AppError);
  });

  it("accepts the two-thousand-character limit", () => {
    expect(normalizeMessageBody("x".repeat(2000))).toHaveLength(2000);
  });
});
