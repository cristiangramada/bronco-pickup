import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { normalizeReportReason } from "./moderation";

describe("normalizeReportReason", () => {
  it("trims a valid reason", () => {
    expect(normalizeReportReason("  abusive language  ")).toBe("abusive language");
  });

  it.each([null, 42, {}, "", "   ", "x".repeat(1001)])("rejects invalid input", (value) => {
    expect(() => normalizeReportReason(value)).toThrowError(AppError);
  });

  it("accepts the one-thousand-character limit", () => {
    expect(normalizeReportReason("x".repeat(1000))).toHaveLength(1000);
  });
});
