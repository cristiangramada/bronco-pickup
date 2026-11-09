import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthGateway, Viewer } from "@/application/auth";
import { AppError } from "@/application/errors";

/**
 * Account Server Actions (FR-01): what each action reads from the form, which gateway call it makes,
 * where it sends the browser next, and how it handles the recovery marker and cookies. The gateway
 * and session helpers are fakes here; real Supabase Auth is exercised by tests/db/auth-flow.test.ts
 * and e2e/auth.spec.ts.
 */

class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`);
  }
}

const gateway = {
  getUser: vi.fn(),
  signUp: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  resendConfirmation: vi.fn(),
  requestPasswordReset: vi.fn(),
  verifyEmailLink: vi.fn(),
  exchangeCode: vi.fn(),
  updatePassword: vi.fn(),
  getOwnProfile: vi.fn(),
  ensureProfile: vi.fn(),
} satisfies Record<keyof AuthGateway, unknown>;

const session = {
  getAuthGateway: vi.fn(async (): Promise<AuthGateway> => gateway as unknown as AuthGateway),
  getViewer: vi.fn(async (): Promise<Viewer> => ({ status: "visitor" })),
  clearAuthCookies: vi.fn(async () => {}),
  clearRecovery: vi.fn(async () => {}),
  markRecovery: vi.fn(async () => {}),
  hasRecoveryFor: vi.fn(async () => false),
};

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
vi.mock("@/server/session", () => session);

const actions = await import("./actions");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

async function redirectOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (err) {
    if (err instanceof Redirect) return err.to;
    throw err;
  }
  throw new Error("expected a redirect");
}

const SITE = "http://localhost:3000";
const STUDENT: Viewer = { status: "student", userId: "user-1", email: "ana@cpp.edu", profile: { displayName: "Ana", avatarPath: null, role: "student" } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", SITE);
  session.getAuthGateway.mockResolvedValue(gateway as unknown as AuthGateway);
  session.getViewer.mockResolvedValue({ status: "visitor" });
  session.hasRecoveryFor.mockResolvedValue(false);
});

describe("registerAction", () => {
  const valid = { displayName: " Ana Lopez ", email: "Ana@CPP.edu", password: "long-enough-1", confirmPassword: "long-enough-1" };

  it("signs up with normalized values and a confirmation link back to the page the student came from", async () => {
    const out = await actions.registerAction(null, form({ ...valid, next: "/games/abc?x=1" }));
    expect(out).toMatchObject({ ok: true, values: { email: "ana@cpp.edu" } });
    expect(gateway.signUp).toHaveBeenCalledWith({ email: "ana@cpp.edu", password: "long-enough-1", displayName: "Ana Lopez", emailRedirectTo: `${SITE}/games/abc?x=1` });
  });

  it("never puts another site in the confirmation link", async () => {
    await actions.registerAction(null, form({ ...valid, next: "https://evil.example/phish" }));
    expect(gateway.signUp.mock.calls[0][0].emailRedirectTo).toBe(`${SITE}/games`);
  });

  it("returns field errors without calling Auth, and never echoes the password", async () => {
    const out = await actions.registerAction(null, form({ ...valid, email: "ana@gmail.com", confirmPassword: "different-1" }));
    expect(out).toMatchObject({ ok: false, code: "VALIDATION", fieldErrors: { email: [expect.any(String)], confirmPassword: [expect.any(String)] } });
    expect(JSON.stringify(out)).not.toContain("long-enough-1");
    expect(gateway.signUp).not.toHaveBeenCalled();
  });

  it("says accounts are unavailable when the gateway can't be created", async () => {
    session.getAuthGateway.mockRejectedValueOnce(new Error("no config"));
    expect(await actions.registerAction(null, form(valid))).toMatchObject({ ok: false, code: "UNAVAILABLE" });
  });
});

describe("signInAction", () => {
  it("signs in, clears any recovery marker and continues to a safe local path with a full load", async () => {
    const out = await actions.signInAction(null, form({ email: "ana@cpp.edu", password: "pw-123456", next: "/my-games?view=hosting" }));
    expect(gateway.signIn).toHaveBeenCalledWith({ email: "ana@cpp.edu", password: "pw-123456" });
    expect(session.clearRecovery).toHaveBeenCalled();
    expect(out).toEqual({ ok: true, message: "You're signed in.", continueTo: "/my-games?view=hosting" });
  });

  it("an off-site or protocol-relative next falls back to discovery", async () => {
    for (const next of ["https://evil.example", "//evil.example", "/sign-in?next=/x", "javascript:alert(1)"]) {
      const out = await actions.signInAction(null, form({ email: "ana@cpp.edu", password: "pw-123456", next }));
      expect(out).toMatchObject({ ok: true, continueTo: "/games" });
    }
  });

  it("a refused sign-in returns the provider-safe message and keeps the session state untouched", async () => {
    gateway.signIn.mockRejectedValueOnce(new AppError("UNAUTHENTICATED", "Email or password is incorrect."));
    const out = await actions.signInAction(null, form({ email: "ana@cpp.edu", password: "wrong-pass", next: "/profile" }));
    expect(out).toMatchObject({ ok: false, code: "UNAUTHENTICATED", message: "Email or password is incorrect." });
    expect(out).not.toHaveProperty("continueTo");
    expect(session.clearRecovery).not.toHaveBeenCalled();
  });

  it("is unavailable without a gateway", async () => {
    session.getAuthGateway.mockRejectedValueOnce(new Error("down"));
    expect(await actions.signInAction(null, form({ email: "a@cpp.edu", password: "x" }))).toMatchObject({ code: "UNAVAILABLE" });
    expect(gateway.signIn).not.toHaveBeenCalled();
  });
});

describe("email links", () => {
  it("resend confirmation links back to the safe next path", async () => {
    const out = await actions.resendConfirmationAction(null, form({ email: "ana@cpp.edu", next: "/games/new" }));
    expect(out.ok).toBe(true);
    expect(gateway.resendConfirmation).toHaveBeenCalledWith({ email: "ana@cpp.edu", emailRedirectTo: `${SITE}/games/new` });
  });

  it("forgot password always links to the reset page", async () => {
    const out = await actions.forgotPasswordAction(null, form({ email: "ana@cpp.edu", next: "https://evil.example" }));
    expect(out.ok).toBe(true);
    expect(gateway.requestPasswordReset).toHaveBeenCalledWith({ email: "ana@cpp.edu", redirectTo: `${SITE}/reset-password` });
  });

  it("both are unavailable without a gateway", async () => {
    session.getAuthGateway.mockRejectedValue(new Error("down"));
    expect(await actions.resendConfirmationAction(null, form({ email: "ana@cpp.edu" }))).toMatchObject({ code: "UNAVAILABLE" });
    expect(await actions.forgotPasswordAction(null, form({ email: "ana@cpp.edu" }))).toMatchObject({ code: "UNAVAILABLE" });
  });
});

describe("confirmEmailLinkAction", () => {
  const TOKEN = "pkce_abcdef0123456789";

  it("rejects malformed tokens and unknown types before calling Auth", async () => {
    for (const fields of [{ token_hash: "short", type: "email" }, { token_hash: "has spaces in it!!", type: "email" }, { token_hash: TOKEN, type: "magiclink" }]) {
      expect(await actions.confirmEmailLinkAction(null, form(fields))).toMatchObject({ ok: false, code: "VALIDATION" });
    }
    expect(gateway.verifyEmailLink).not.toHaveBeenCalled();
  });

  it("a confirmation link (email or legacy signup) signs in and continues to the safe next path", async () => {
    gateway.verifyEmailLink.mockResolvedValue("user-1");
    for (const type of ["email", "signup"]) {
      const out = await actions.confirmEmailLinkAction(null, form({ token_hash: TOKEN, type, next: `${SITE}/my-games` }));
      expect(out).toMatchObject({ ok: true, continueTo: "/my-games" });
    }
    expect(gateway.verifyEmailLink).toHaveBeenCalledWith({ tokenHash: TOKEN, type: "email" });
    expect(session.markRecovery).not.toHaveBeenCalled();
    expect(session.clearRecovery).toHaveBeenCalledTimes(2);
  });

  it("a recovery link sets the recovery marker for that user and continues to the reset page", async () => {
    gateway.verifyEmailLink.mockResolvedValue("user-7");
    const out = await actions.confirmEmailLinkAction(null, form({ token_hash: TOKEN, type: "recovery", next: "/profile" }));
    expect(out).toMatchObject({ ok: true, continueTo: "/reset-password" });
    expect(session.markRecovery).toHaveBeenCalledWith("user-7");
  });

  it("an expired or used link shows the gateway's message; unexpected errors are generic", async () => {
    gateway.verifyEmailLink.mockRejectedValueOnce(new AppError("VALIDATION", "This link has expired."));
    expect(await actions.confirmEmailLinkAction(null, form({ token_hash: TOKEN, type: "email" }))).toEqual({ ok: false, message: "This link has expired.", code: "VALIDATION" });
    gateway.verifyEmailLink.mockRejectedValueOnce(new Error("socket hang up"));
    expect(await actions.confirmEmailLinkAction(null, form({ token_hash: TOKEN, type: "email" }))).toMatchObject({ ok: false, code: "INTERNAL" });
    session.getAuthGateway.mockRejectedValueOnce(new Error("down"));
    expect(await actions.confirmEmailLinkAction(null, form({ token_hash: TOKEN, type: "email" }))).toMatchObject({ code: "UNAVAILABLE" });
  });
});

describe("resetPasswordAction", () => {
  const passwords = { password: "brand-new-pass", confirmPassword: "brand-new-pass" };

  it("refuses visitors and sessions without this user's recovery marker", async () => {
    expect(await actions.resetPasswordAction(null, form(passwords))).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    session.getViewer.mockResolvedValue(STUDENT);
    session.hasRecoveryFor.mockResolvedValue(false);
    expect(await actions.resetPasswordAction(null, form(passwords))).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(session.hasRecoveryFor).toHaveBeenCalledWith("user-1");
    expect(gateway.updatePassword).not.toHaveBeenCalled();
  });

  it("changes the password with a recovery marker and then clears it", async () => {
    session.getViewer.mockResolvedValue(STUDENT);
    session.hasRecoveryFor.mockResolvedValue(true);
    expect(await actions.resetPasswordAction(null, form(passwords))).toMatchObject({ ok: true });
    expect(gateway.updatePassword).toHaveBeenCalledWith("brand-new-pass");
    expect(session.clearRecovery).toHaveBeenCalled();
  });

  it("keeps the marker when the new password is refused, and is unavailable without a gateway", async () => {
    session.getViewer.mockResolvedValue(STUDENT);
    session.hasRecoveryFor.mockResolvedValue(true);
    expect(await actions.resetPasswordAction(null, form({ password: "short", confirmPassword: "short" }))).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(session.clearRecovery).not.toHaveBeenCalled();
    session.getAuthGateway.mockRejectedValueOnce(new Error("down"));
    expect(await actions.resetPasswordAction(null, form(passwords))).toMatchObject({ code: "UNAVAILABLE" });
  });
});

describe("sign-out", () => {
  it("signs out with Auth, then clears the auth cookies and the recovery marker", async () => {
    await actions.signOutNowAction();
    expect(gateway.signOut).toHaveBeenCalled();
    expect(session.clearAuthCookies).toHaveBeenCalled();
    expect(session.clearRecovery).toHaveBeenCalled();
  });

  it("clears the cookies even when Auth is unreachable or the gateway can't be created", async () => {
    gateway.signOut.mockRejectedValueOnce(new Error("down"));
    await actions.signOutNowAction();
    session.getAuthGateway.mockRejectedValueOnce(new Error("no config"));
    await actions.signOutNowAction();
    expect(session.clearAuthCookies).toHaveBeenCalledTimes(2);
  });

  it("the no-JavaScript form ends with a redirect to the signed-out page", async () => {
    expect(await redirectOf(() => actions.signOutAction())).toBe("/sign-in?signed_out=1");
    expect(session.clearAuthCookies).toHaveBeenCalled();
  });
});

describe("retryProfileAction (D07)", () => {
  it("visitors are sent to sign-in with the page to return to", async () => {
    expect(await redirectOf(() => actions.retryProfileAction(form({ returnTo: "/games/new" })))).toBe("/sign-in?next=%2Fgames%2Fnew");
    expect(gateway.ensureProfile).not.toHaveBeenCalled();
  });

  it("retries the bootstrap and returns to the same (safe) page, even if it fails again", async () => {
    session.getViewer.mockResolvedValue({ status: "profile_missing", userId: "user-1", email: "ana@cpp.edu" });
    expect(await redirectOf(() => actions.retryProfileAction(form({ returnTo: "/profile" })))).toBe("/profile");
    expect(gateway.ensureProfile).toHaveBeenCalledTimes(1);
    gateway.ensureProfile.mockRejectedValueOnce(new Error("still failing"));
    expect(await redirectOf(() => actions.retryProfileAction(form({ returnTo: "https://evil.example" })))).toBe("/games");
  });
});
