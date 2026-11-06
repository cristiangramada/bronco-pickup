import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { inject } from "vitest";
import { register, requestPasswordReset, resolveViewer, signIn, changePassword } from "@/application/auth";
import { AppError } from "@/application/errors";
import { createAuthGateway } from "@/data/auth-gateway";
import type { Database } from "@/data/database.types";
import { env, privileged, testEmail, testPassword } from "./helpers";

/**
 * Stage 3: the AuthGateway adapter and auth use cases against the REAL local Supabase Auth server
 * and its Mailpit test inbox. Nothing here is mocked. Email confirmation proves control of an inbox
 * whose address is exactly @cpp.edu; it is not identity verification or university SSO, and these
 * tests only show the confirmation setting is enforced, not who the person is.
 */

const mailpit = inject("mailpitUrl");
const SITE = "http://localhost:3000";

function browserLikeClient() {
  // In-memory session, like one browser's cookie jar.
  return createClient<Database>(env.apiUrl, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function gateway() {
  const db = browserLikeClient();
  return { db, auth: createAuthGateway(db) };
}

interface MailSummary {
  ID: string;
  Subject: string;
}

async function messagesFor(email: string): Promise<MailSummary[]> {
  const res = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
  const body = (await res.json()) as { messages: MailSummary[] };
  return body.messages;
}

/** Waits for the newest email to `email` whose subject matches, and returns its first link. */
async function latestLink(email: string, subject: RegExp): Promise<URL> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const match = (await messagesFor(email)).find((m) => subject.test(m.Subject));
    if (match) {
      const full = (await (await fetch(`${mailpit}/api/v1/message/${match.ID}`)).json()) as { HTML: string };
      const href = /href="([^"]+)"/.exec(full.HTML)?.[1];
      if (!href) throw new Error("email has no link");
      return new URL(href.replaceAll("&amp;", "&"));
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no "${subject}" email for ${email}`);
}

async function authUserCount(email: string): Promise<number> {
  const { rows } = await privileged.query<{ n: string }>("select count(*) as n from auth.users where lower(email) = lower($1)", [email]);
  return Number(rows[0].n);
}

async function registerViaUseCase(label: string, overrides: Partial<{ email: string; password: string; displayName: string }> = {}) {
  const email = overrides.email ?? testEmail(label);
  const password = overrides.password ?? testPassword();
  const { auth } = gateway();
  const result = await register(
    auth,
    { displayName: overrides.displayName ?? `Student ${label}`, email, password, confirmPassword: password },
    `${SITE}/games/00000000-0000-4000-8000-000000000000`,
  );
  return { email, password, result };
}

describe("registration and confirmation (FR-01, A01)", () => {
  it("registers an eligible address, sends a confirmation link and blocks sign-in until confirmed", async () => {
    const { email, password, result } = await registerViaUseCase("af-reg-ok", { displayName: "  Maya   Rodriguez " });
    expect(result.ok).toBe(true);
    expect(await authUserCount(email)).toBe(1);

    // Not confirmed: sign-in is refused, and the session never exists.
    const before = gateway();
    const denied = await signIn(before.auth, { email, password });
    expect(denied).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await before.auth.getUser()).toBeNull();

    // The confirmation email links to /auth/confirm with a token hash and the intended return URL.
    const link = await latestLink(email, /confirm your bronco pickup account/i);
    expect(link.pathname).toBe("/auth/confirm");
    expect(link.searchParams.get("type")).toBe("email");
    expect(link.searchParams.get("next")).toBe(`${SITE}/games/00000000-0000-4000-8000-000000000000`);

    const confirmer = gateway();
    const userId = await confirmer.auth.verifyEmailLink({ tokenHash: link.searchParams.get("token_hash")!, type: "email" });
    const viewer = await resolveViewer(confirmer.auth);
    expect(viewer).toMatchObject({ status: "student", userId, email, profile: { role: "student" } });
    // Profile bootstrap used the display name from registration.
    expect(viewer.status === "student" && viewer.profile.displayName).toBe("Maya   Rodriguez");

    // A token hash works once.
    await expect(gateway().auth.verifyEmailLink({ tokenHash: link.searchParams.get("token_hash")!, type: "email" })).rejects.toMatchObject({
      code: "VALIDATION",
    });

    // Now password sign-in works.
    const after = gateway();
    expect(await signIn(after.auth, { email, password })).toEqual({ ok: true });
    expect((await after.auth.getUser())?.id).toBe(userId);
  });

  it.each([
    ["gmail", "bp-e2e@gmail.com"],
    ["subdomain", "bp-e2e@mail.cpp.edu"],
    ["suffix", "bp-e2e@cpp.edu.evil.com"],
    ["look-alike", "bp-e2e@cpp-edu.com"],
  ])("rejects a %s address in the form check and stores nothing", async (_label, email) => {
    const { result } = await registerViaUseCase("af-x", { email });
    expect(result).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(!result.ok && result.fieldErrors?.email).toBeTruthy();
    expect(await authUserCount(email)).toBe(0);
  });

  it("the Auth boundary itself rejects ineligible addresses when the form check is bypassed", async () => {
    // Calling the adapter directly skips the use-case validation: the hook still refuses.
    const { auth } = gateway();
    const email = "bp-direct@cpp.edu.evil.com";
    await expect(auth.signUp({ email, password: testPassword(), displayName: "x", emailRedirectTo: SITE })).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { email: [expect.stringMatching(/@cpp\.edu/)] },
    });
    expect(await authUserCount(email)).toBe(0);
  });

  it("answers a duplicate registration exactly like a new one and creates no second account", async () => {
    const user = await privileged.createUser("af-dup");
    const { result } = await registerViaUseCase("af-dup", { email: user.email });
    const fresh = await registerViaUseCase("af-dup-fresh");
    expect(result).toEqual(fresh.result.ok ? { ...fresh.result, values: { email: user.email } } : fresh.result);
    expect(await authUserCount(user.email)).toBe(1);
    // The existing account's password was not changed by the duplicate attempt.
    expect(await signIn(gateway().auth, { email: user.email, password: user.password })).toEqual({ ok: true });
  });

  it("enforces A09 passwords at the provider as well as in the form", async () => {
    const { auth } = gateway();
    await expect(auth.signUp({ email: testEmail("af-pw7"), password: "a".repeat(7), displayName: "x", emailRedirectTo: SITE })).rejects.toBeInstanceOf(
      AppError,
    );
    const long = await registerViaUseCase("af-pw73", { password: "a".repeat(73) });
    expect(long.result).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await authUserCount(testEmail("af-pw73"))).toBe(0);
  });

  it("never takes the role from signup metadata", async () => {
    const email = testEmail("af-meta-admin");
    const db = browserLikeClient();
    await db.auth.signUp({ email, password: testPassword(), options: { data: { display_name: "Sneaky", role: "administrator" } } });
    const { rows } = await privileged.query<{ role: string }>(
      "select p.role from public.profiles p join auth.users u on u.id = p.id where u.email = $1",
      [email],
    );
    expect(rows).toEqual([{ role: "student" }]);
  });

  it("resends a confirmation link for an unconfirmed account", async () => {
    const { email } = await registerViaUseCase("af-resend");
    await new Promise((r) => setTimeout(r, 1100)); // local max_frequency is 1 s per address
    const before = (await messagesFor(email)).length;
    await gateway().auth.resendConfirmation({ email, emailRedirectTo: `${SITE}/games` });
    for (let i = 0; i < 40 && (await messagesFor(email)).length <= before; i++) await new Promise((r) => setTimeout(r, 250));
    expect((await messagesFor(email)).length).toBe(before + 1);
  });
});

describe("sign-in, sessions and sign-out (FR-01, D07)", () => {
  it("rejects a wrong password with a generic message", async () => {
    const user = await privileged.createUser("af-wrong-pw");
    const result = await signIn(gateway().auth, { email: user.email, password: "definitely-wrong" });
    expect(result).toEqual({ ok: false, message: "Email or password is incorrect.", values: { email: user.email }, code: "UNAUTHENTICATED" });
    // Unknown accounts get the same answer.
    const unknown = await signIn(gateway().auth, { email: testEmail("af-nobody"), password: "definitely-wrong" });
    expect(unknown).toMatchObject({ ok: false, message: "Email or password is incorrect." });
  });

  it("sign-out revokes the refresh token and clears the session", async () => {
    const user = await privileged.createUser("af-signout");
    const { db, auth } = gateway();
    await auth.signIn({ email: user.email, password: user.password });
    const session = (await db.auth.getSession()).data.session!;
    expect(await auth.getUser()).not.toBeNull();

    await auth.signOut();
    expect(await auth.getUser()).toBeNull();

    // The old refresh token can't mint a new session.
    const replay = browserLikeClient();
    const { error } = await replay.auth.refreshSession({ refresh_token: session.refresh_token });
    expect(error).not.toBeNull();
    // And the old access token is rejected by the Auth server (session revoked).
    const { data } = await replay.auth.getUser(session.access_token);
    expect(data.user).toBeNull();
  });

  it("a session revoked on the server (expiry, admin sign-out) resolves to a visitor", async () => {
    const user = await privileged.createUser("af-revoked");
    const { auth } = gateway();
    await auth.signIn({ email: user.email, password: user.password });
    expect((await resolveViewer(auth)).status).toBe("student");
    await privileged.query("delete from auth.sessions where user_id = $1", [user.id]);
    expect(await resolveViewer(auth)).toEqual({ status: "visitor" });
  });

  it("a tampered access token is rejected", async () => {
    const victim = await privileged.createUser("af-victim");
    const attacker = await privileged.createUser("af-attacker");
    const { db } = gateway();
    await db.auth.signInWithPassword({ email: attacker.email, password: attacker.password });
    const token = (await db.auth.getSession()).data.session!.access_token;
    const [header, payload, signature] = token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const forged = [header, Buffer.from(JSON.stringify({ ...claims, sub: victim.id })).toString("base64url"), signature].join(".");
    const { data } = await browserLikeClient().auth.getUser(forged);
    expect(data.user).toBeNull();
    const claimsCheck = await browserLikeClient().auth.getClaims(forged);
    expect(claimsCheck.data).toBeNull();
  });

  it("D07: a missing profile is recreated by the server-side retry", async () => {
    const user = await privileged.createUser("af-bootstrap", { displayName: "Boot Strap" });
    await privileged.query("delete from public.profiles where id = $1", [user.id]);
    const { auth } = gateway();
    await auth.signIn({ email: user.email, password: user.password });
    const viewer = await resolveViewer(auth);
    expect(viewer).toMatchObject({ status: "student", profile: { displayName: "Boot Strap", role: "student" } });
    const { rows } = await privileged.query("select 1 from public.profiles where id = $1", [user.id]);
    expect(rows).toHaveLength(1);
  });

  it("an administrator's role comes from the profile row", async () => {
    const user = await privileged.createUser("af-admin-role");
    await privileged.makeAdministrator(user.email);
    const { auth } = gateway();
    await auth.signIn({ email: user.email, password: user.password });
    expect(await resolveViewer(auth)).toMatchObject({ status: "student", profile: { role: "administrator" } });
  });
});

describe("password reset (D01, D07)", () => {
  it("emails a one-time recovery link and lets the student choose a new password", async () => {
    const user = await privileged.createUser("af-reset");
    const result = await requestPasswordReset(gateway().auth, user.email, `${SITE}/reset-password`);
    expect(result.ok).toBe(true);

    const link = await latestLink(user.email, /reset your bronco pickup password/i);
    expect(link.pathname).toBe("/auth/confirm");
    expect(link.searchParams.get("type")).toBe("recovery");
    expect(link.searchParams.get("next")).toBe("/reset-password");

    const { auth } = gateway();
    await auth.verifyEmailLink({ tokenHash: link.searchParams.get("token_hash")!, type: "recovery" });
    const newPassword = testPassword();
    expect(await changePassword(auth, { password: newPassword, confirmPassword: newPassword })).toMatchObject({ ok: true });

    expect(await signIn(gateway().auth, { email: user.email, password: user.password })).toMatchObject({ ok: false });
    expect(await signIn(gateway().auth, { email: user.email, password: newPassword })).toEqual({ ok: true });
  });

  it("answers the same for an address with no account, and sends nothing", async () => {
    const email = testEmail("af-reset-nobody");
    const known = await privileged.createUser("af-reset-known");
    const a = await requestPasswordReset(gateway().auth, email, `${SITE}/reset-password`);
    const b = await requestPasswordReset(gateway().auth, known.email, `${SITE}/reset-password`);
    expect(a).toEqual(b);
    await new Promise((r) => setTimeout(r, 750));
    expect(await messagesFor(email)).toHaveLength(0);
  });

  it("a reset does not create or confirm an ineligible account", async () => {
    const result = await requestPasswordReset(gateway().auth, "bp-reset@gmail.com", `${SITE}/reset-password`);
    expect(result.ok).toBe(false);
    expect(await authUserCount("bp-reset@gmail.com")).toBe(0);
  });
});
