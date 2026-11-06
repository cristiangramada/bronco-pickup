import { describe, expect, it } from "vitest";
import { AppError, toErrorResponse } from "./errors";

describe("toErrorResponse", () => {
  it("maps AppError codes to contract statuses with field errors", () => {
    const res = toErrorResponse(new AppError("VALIDATION", "Check the form", { title: ["Required"] }));
    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      error: { code: "VALIDATION", message: "Check the form", field_errors: { title: ["Required"] } },
    });
  });

  it("maps capacity conflicts to 409", () => {
    expect(toErrorResponse(new AppError("FULL", "Game is full")).status).toBe(409);
  });

  it("hides details of unknown errors", () => {
    const res = toErrorResponse(new Error("relation \"games\" does not exist; password=secret"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret");
    expect(res.body.error.code).toBe("INTERNAL");
  });
});
