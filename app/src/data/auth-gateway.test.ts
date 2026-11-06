import { describe, expect, it } from "vitest";
import { toAuthAppError } from "./auth-gateway";

describe("toAuthAppError", () => {
  it.each([
    [{ code: "invalid_credentials", status: 400 }, "UNAUTHENTICATED", /incorrect/],
    [{ code: "email_not_confirmed", status: 400 }, "FORBIDDEN", /confirm/i],
    [{ code: "weak_password", status: 422 }, "VALIDATION", /password/i],
    [{ code: "same_password", status: 422 }, "VALIDATION", /not used/],
    [{ code: "otp_expired", status: 403 }, "VALIDATION", /expired/],
    [{ code: "flow_state_not_found", status: 404 }, "VALIDATION", /expired/],
    [{ code: "over_email_send_rate_limit", status: 429 }, "RATE_LIMITED", /wait/i],
    [{ code: "signup_disabled", status: 422 }, "UNAVAILABLE", /closed/],
    [{ code: "session_not_found", status: 403 }, "UNAUTHENTICATED", /expired/],
    [{ code: "email_address_invalid", status: 400 }, "VALIDATION", /valid email/],
    [{ code: "user_banned", status: 403 }, "FORBIDDEN", /can't sign in/],
    // The before-user-created hook's 403 for an ineligible domain.
    [{ code: "unknown", status: 403, message: "Use your @cpp.edu email address to register." }, "VALIDATION", /@cpp\.edu/],
    [{ status: 429 }, "RATE_LIMITED", /wait/i],
    [{ status: 0, name: "AuthRetryableFetchError" }, "UNAVAILABLE", /unavailable/],
    [{ status: 503 }, "UNAVAILABLE", /unavailable/],
    [{ code: "something_new", status: 400, message: "raw provider text" }, "INTERNAL", /went wrong/],
  ] as const)("%j → %s", (input, code, message) => {
    const err = toAuthAppError(input);
    expect(err.code).toBe(code);
    expect(err.message).toMatch(message);
    expect(err.message).not.toContain("raw provider text");
  });

  it("attaches the email field error for ineligible domains", () => {
    expect(toAuthAppError({ status: 403 }).fieldErrors?.email).toBeDefined();
  });
});
