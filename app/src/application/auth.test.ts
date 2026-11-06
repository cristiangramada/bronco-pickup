import { describe, expect, it, vi } from "vitest";
import {
  changePassword,
  register,
  requestPasswordReset,
  resendConfirmation,
  resolveViewer,
  signIn,
  type AuthGateway,
  type AuthUser,
  type OwnProfileSummary,
} from "./auth";
import { AppError } from "./errors";

const profile: OwnProfileSummary = { displayName: "Maya", avatarPath: null, role: "student" };
const user: AuthUser = { id: "00000000-0000-4000-8000-000000000001", email: "maya@cpp.edu", emailConfirmed: true };

function fakeGateway(overrides: Partial<AuthGateway> = {}): AuthGateway {
  return {
    getUser: vi.fn(async () => user),
    signUp: vi.fn(async () => {}),
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    resendConfirmation: vi.fn(async () => {}),
    requestPasswordReset: vi.fn(async () => {}),
    verifyEmailLink: vi.fn(async () => user.id),
    exchangeCode: vi.fn(async () => {}),
    updatePassword: vi.fn(async () => {}),
    getOwnProfile: vi.fn(async () => profile),
    ensureProfile: vi.fn(async () => profile),
    ...overrides,
  };
}

describe("resolveViewer", () => {
  it("is a visitor without a valid session", async () => {
    expect(await resolveViewer(fakeGateway({ getUser: async () => null }))).toEqual({ status: "visitor" });
  });

  it("treats unconfirmed or ineligible sessions as visitors (A03/A01)", async () => {
    expect(await resolveViewer(fakeGateway({ getUser: async () => ({ ...user, emailConfirmed: false }) }))).toEqual({ status: "visitor" });
    expect(await resolveViewer(fakeGateway({ getUser: async () => ({ ...user, email: "maya@gmail.com" }) }))).toEqual({ status: "visitor" });
  });

  it("returns the student with the profile from the database", async () => {
    const gateway = fakeGateway();
    expect(await resolveViewer(gateway)).toEqual({ status: "student", userId: user.id, email: user.email, profile });
    expect(gateway.ensureProfile).not.toHaveBeenCalled();
  });

  it("retries bootstrap on the server when the profile is missing (D07)", async () => {
    const gateway = fakeGateway({ getOwnProfile: async () => null });
    expect((await resolveViewer(gateway)).status).toBe("student");
    expect(gateway.ensureProfile).toHaveBeenCalledOnce();
  });

  it("retries bootstrap when reading the profile fails", async () => {
    const gateway = fakeGateway({
      getOwnProfile: async () => {
        throw new AppError("UNAVAILABLE", "down");
      },
    });
    expect((await resolveViewer(gateway)).status).toBe("student");
  });

  it("reports profile_missing when the retry also fails, never a fake profile", async () => {
    const gateway = fakeGateway({
      getOwnProfile: async () => null,
      ensureProfile: async () => {
        throw new AppError("INTERNAL", "boom");
      },
    });
    expect(await resolveViewer(gateway)).toEqual({ status: "profile_missing", userId: user.id, email: user.email });
  });
});

const goodRegistration = { displayName: " Maya ", email: " Maya@CPP.edu ", password: "correct-horse", confirmPassword: "correct-horse" };

describe("register", () => {
  it("validates every field before calling Auth, and never returns the password", async () => {
    const gateway = fakeGateway();
    const result = await register(gateway, { displayName: "", email: "maya@cpp.edu.evil.com", password: "short", confirmPassword: "short" }, "x");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["displayName", "email", "password"]);
      expect(JSON.stringify(result)).not.toContain("short");
    }
    expect(gateway.signUp).not.toHaveBeenCalled();
  });

  it("requires matching passwords", async () => {
    const result = await register(fakeGateway(), { ...goodRegistration, confirmPassword: "different-1" }, "x");
    expect(!result.ok && result.fieldErrors?.confirmPassword).toBeTruthy();
  });

  it("normalizes and passes the redirect, answering with check-your-inbox", async () => {
    const gateway = fakeGateway();
    const result = await register(gateway, goodRegistration, "http://localhost:3000/games/1");
    expect(result).toMatchObject({ ok: true, values: { email: "maya@cpp.edu" } });
    expect(gateway.signUp).toHaveBeenCalledWith({
      email: "maya@cpp.edu",
      password: "correct-horse",
      displayName: "Maya",
      emailRedirectTo: "http://localhost:3000/games/1",
    });
  });

  it("surfaces provider errors with the entered values kept", async () => {
    const gateway = fakeGateway({
      signUp: async () => {
        throw new AppError("RATE_LIMITED", "Too many attempts.");
      },
    });
    expect(await register(gateway, goodRegistration, "x")).toMatchObject({
      ok: false,
      code: "RATE_LIMITED",
      values: { email: "maya@cpp.edu", displayName: "Maya" },
    });
  });

  it("hides unexpected errors behind a generic message", async () => {
    const gateway = fakeGateway({
      signUp: async () => {
        throw new Error("secret internals");
      },
    });
    const result = await register(gateway, goodRegistration, "x");
    expect(result).toMatchObject({ ok: false, code: "INTERNAL" });
    expect(JSON.stringify(result)).not.toContain("internals");
  });
});

describe("signIn", () => {
  it("requires both fields", async () => {
    const result = await signIn(fakeGateway(), { email: " ", password: "" });
    expect(!result.ok && Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["email", "password"]);
  });

  it("answers ineligible addresses like a wrong password without calling Auth", async () => {
    const gateway = fakeGateway();
    expect(await signIn(gateway, { email: "maya@gmail.com", password: "whatever-1" })).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(gateway.signIn).not.toHaveBeenCalled();
  });

  it("signs in with the normalized email", async () => {
    const gateway = fakeGateway();
    expect(await signIn(gateway, { email: "MAYA@cpp.edu", password: "pw-12345678" })).toEqual({ ok: true });
    expect(gateway.signIn).toHaveBeenCalledWith({ email: "maya@cpp.edu", password: "pw-12345678" });
  });

  it("passes on gateway errors", async () => {
    const gateway = fakeGateway({
      signIn: async () => {
        throw new AppError("UNAUTHENTICATED", "Email or password is incorrect.");
      },
    });
    expect(await signIn(gateway, { email: "maya@cpp.edu", password: "nope-nope" })).toMatchObject({ ok: false, values: { email: "maya@cpp.edu" } });
  });
});

describe("password reset and confirmation resend (no account discovery)", () => {
  it("validates the address", async () => {
    expect((await requestPasswordReset(fakeGateway(), "x@gmail.com", "r")).ok).toBe(false);
    expect((await resendConfirmation(fakeGateway(), "", "r")).ok).toBe(false);
  });

  it("answers the same whether or not Auth complains", async () => {
    const quiet = await requestPasswordReset(fakeGateway(), "maya@cpp.edu", "r");
    const failing = await requestPasswordReset(
      fakeGateway({
        requestPasswordReset: async () => {
          throw new AppError("INTERNAL", "x");
        },
      }),
      "maya@cpp.edu",
      "r",
    );
    expect(failing).toEqual(quiet);
    expect(quiet.ok).toBe(true);
  });

  it("does report rate limits and outages so the student can retry", async () => {
    const limited = fakeGateway({
      requestPasswordReset: async () => {
        throw new AppError("RATE_LIMITED", "slow down");
      },
      resendConfirmation: async () => {
        throw new AppError("UNAVAILABLE", "down");
      },
    });
    expect(await requestPasswordReset(limited, "maya@cpp.edu", "r")).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(await resendConfirmation(limited, "maya@cpp.edu", "r")).toMatchObject({ ok: false, code: "UNAVAILABLE" });
  });

  it("resend hides other errors", async () => {
    const gateway = fakeGateway({
      resendConfirmation: async () => {
        throw new AppError("VALIDATION", "x");
      },
    });
    expect((await resendConfirmation(gateway, "maya@cpp.edu", "r")).ok).toBe(true);
  });
});

describe("changePassword", () => {
  it("applies A09 and the confirmation match", async () => {
    expect(await changePassword(fakeGateway(), { password: "a".repeat(73), confirmPassword: "a".repeat(73) })).toMatchObject({ ok: false });
    expect(await changePassword(fakeGateway(), { password: "abcdefgh", confirmPassword: "abcdefgx" })).toMatchObject({ ok: false });
  });

  it("updates the password", async () => {
    const gateway = fakeGateway();
    expect((await changePassword(gateway, { password: "abcdefgh", confirmPassword: "abcdefgh" })).ok).toBe(true);
    expect(gateway.updatePassword).toHaveBeenCalledWith("abcdefgh");
  });

  it("reports provider errors", async () => {
    const gateway = fakeGateway({
      updatePassword: async () => {
        throw new AppError("VALIDATION", "Choose a password you have not used.", { password: ["different"] });
      },
    });
    expect(await changePassword(gateway, { password: "abcdefgh", confirmPassword: "abcdefgh" })).toMatchObject({ ok: false, code: "VALIDATION" });
  });
});
