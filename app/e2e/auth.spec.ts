import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createConfirmedUser, e2eEmail, e2ePassword, emailLink, sql, userCount } from "./support/local-stack";

/**
 * Stage 3 end-to-end authentication against the real local Supabase Auth server and Mailpit inbox,
 * through the production build. Email confirmation here proves control of an exactly-@cpp.edu inbox;
 * it is not university identity verification or SSO.
 */

const SIDEBAR = "aside";

/**
 * Signs in through the form and waits for the outcome, so the next step never races the session
 * cookie: by default until the browser has left /sign-in (success), or with `expectFailure` until
 * the form shows its error.
 */
async function signInViaForm(page: Page, email: string, password: string, next?: string, opts: { expectFailure?: boolean } = {}) {
  await page.goto(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
  await page.getByLabel("CPP email").fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  if (opts.expectFailure) {
    await expect(page.locator("main").getByRole("alert")).toBeVisible();
  } else {
    await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 15_000 });
  }
}

/** Signs out from the sidebar and waits until the server has cleared the session. */
async function signOut(page: Page) {
  await page.locator(SIDEBAR).getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in\?signed_out=1$/);
}

async function expectSignedInAs(page: Page, name: string) {
  await expect(page.locator(SIDEBAR).getByText(name, { exact: true })).toBeVisible();
  await expect(page.locator(SIDEBAR).getByRole("button", { name: "Sign out" })).toBeVisible();
}

async function authCookie(context: BrowserContext) {
  // Session cookies only (sb-<ref>-auth-token[.n]); PKCE "code-verifier" cookies are not a session.
  return (await context.cookies()).filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
}

/** Email links point at the site URL (port 3000); open the same path on the test server. */
function onTestServer(link: URL): string {
  return `${link.pathname}${link.search}`;
}

test.describe("registration and confirmation", () => {
  test("register, confirm from the local inbox, and land signed in on the intended page", async ({ page }) => {
    const email = e2eEmail("reg");
    const password = e2ePassword();
    const intended = "/games/00000000-0000-4000-8000-000000000000";

    await page.goto(`/register?next=${encodeURIComponent(intended)}`);
    await expect(page.getByText(/not official university sign-in/i)).toBeVisible();
    await page.getByLabel("Display name").fill("Riley Bronco");
    await page.getByLabel("CPP email").fill(email.toUpperCase());
    await page.getByLabel(/^Password/).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Check your email" })).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    expect(await userCount(email)).toBe(1);

    // Unconfirmed: sign-in is refused with a way to resend the link.
    await signInViaForm(page, email, password, undefined, { expectFailure: true });
    await expect(page.locator("main").getByRole("alert")).toContainText(/confirm your email address first/i);
    await expect(page.getByRole("button", { name: "Send a new confirmation link" })).toBeVisible();
    expect(await authCookie(page.context())).toHaveLength(0);

    const link = await emailLink(email, /confirm your bronco pickup account/i);
    // Opening the link changes nothing by itself (mail scanners); the button confirms.
    await page.goto(onTestServer(link));
    await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
    expect(await authCookie(page.context())).toHaveLength(0);
    await page.getByRole("button", { name: "Confirm my email" }).click();

    await expect(page).toHaveURL(new RegExp(`${intended}$`));
    await expectSignedInAs(page, "Riley Bronco");

    // Survives a normal refresh, and protected pages are reachable.
    await page.reload();
    await expectSignedInAs(page, "Riley Bronco");
    await page.goto("/my-games");
    await expect(page).toHaveURL(/\/my-games$/);
    await expect(page.getByRole("heading", { name: "My Games" })).toBeVisible();
    // Signed in, the unfinished feature is still labelled honestly with no fake form.
    await expect(page.getByText(/not available yet/i).first()).toBeVisible();
    await expect(page.locator("main form")).toHaveCount(0);

    // The used link can't sign anyone in again.
    await page.context().clearCookies();
    await page.goto(onTestServer(link));
    await page.getByRole("button", { name: "Confirm my email" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText(/expired or was already used/i);
  });

  test("ineligible domains are rejected inline and nothing is stored", async ({ page }) => {
    for (const email of ["bp-e2e@gmail.com", "bp-e2e@mail.cpp.edu", "bp-e2e@cpp.edu.evil.com"]) {
      await page.goto("/register");
      await page.getByLabel("Display name").fill("Nope");
      await page.getByLabel("CPP email").fill(email);
      await page.getByLabel(/^Password/).fill("long-enough-pw");
      await page.getByLabel("Confirm password").fill("long-enough-pw");
      await page.getByRole("button", { name: "Create account" }).click();
      const field = page.getByLabel("CPP email");
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(field).toHaveValue(email);
      await expect(page.getByText(/use your @cpp\.edu email address/i).first()).toBeVisible();
      // Password fields are never refilled.
      await expect(page.getByLabel(/^Password/)).toHaveValue("");
      expect(await userCount(email)).toBe(0);
    }
  });

  test("password rules (A09) and mismatch are explained", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Display name").fill("Short");
    await page.getByLabel("CPP email").fill(e2eEmail("short"));
    await page.getByLabel(/^Password/).fill("1234567");
    await page.getByLabel("Confirm password").fill("1234567");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
    // Focus moves to the error summary.
    await expect(page.locator(":focus")).toContainText("We couldn't do that");

    await page.getByLabel(/^Password/).fill("12345678");
    await page.getByLabel("Confirm password").fill("12345679");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("The passwords do not match.")).toBeVisible();
  });
});

test.describe("sign-in, return paths and sign-out", () => {
  test("protected pages send visitors to sign-in and come back afterwards", async ({ page }) => {
    const user = await createConfirmedUser("return", "Return Student");
    for (const path of ["/my-games", "/profile", "/games/new", "/games/abc/edit", "/games/abc/room", "/admin/reports"]) {
      const res = await page.goto(path);
      await expect(page).toHaveURL(`/sign-in?next=${encodeURIComponent(path)}`);
      expect(res?.status()).toBe(200);
    }
    await signInViaForm(page, user.email, user.password, "/profile");
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("heading", { name: "Your player card", level: 1 })).toBeVisible();
    await expectSignedInAs(page, "Return Student");
  });

  test("public discovery stays open to visitors", async ({ page }) => {
    await page.goto("/games");
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.locator(SIDEBAR).getByText("Not signed in")).toBeVisible();
    await page.goto("/games/00000000-0000-4000-8000-000000000000");
    await expect(page).toHaveURL(/\/games\/0000/);
  });

  test("external and tricky return URLs are ignored", async ({ page }) => {
    const user = await createConfirmedUser("redirect");
    await signInViaForm(page, user.email, user.password, "https://evil.example/phish");
    await expect(page).toHaveURL(/\/games$/);
    for (const next of ["//evil.example", "/\\evil.example", "/sign-in"]) {
      await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
      // Already signed in: the sign-in page forwards to the (sanitized) destination.
      await expect(page).toHaveURL(/\/games$/);
    }
  });

  test("wrong password: generic error, email kept, password cleared, focus on the error", async ({ page }) => {
    const user = await createConfirmedUser("wrongpw");
    await signInViaForm(page, user.email, "not-the-password", undefined, { expectFailure: true });
    const alert = page.locator("main").getByRole("alert");
    await expect(alert).toContainText("Email or password is incorrect.");
    await expect(page.locator(":focus")).toContainText("Email or password is incorrect.");
    await expect(page.getByLabel("CPP email")).toHaveValue(user.email);
    await expect(page.getByLabel(/^Password/)).toHaveValue("");
    expect(await authCookie(page.context())).toHaveLength(0);
  });

  test("sign-out clears the session and the account UI", async ({ page }) => {
    const user = await createConfirmedUser("signout", "Signout Student");
    await signInViaForm(page, user.email, user.password, "/my-games");
    await expectSignedInAs(page, "Signout Student");
    expect((await authCookie(page.context())).length).toBeGreaterThan(0);

    await page.locator(SIDEBAR).getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in\?signed_out=1$/);
    await expect(page.getByText("You are signed out.")).toBeVisible();
    expect(await authCookie(page.context())).toHaveLength(0);

    await page.goBack();
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-games$/);
    await page.goto("/games");
    await expect(page.locator(SIDEBAR).getByText("Not signed in")).toBeVisible();
    await expect(page.getByText("Signout Student")).toHaveCount(0);
  });

  test("switching accounts never shows the previous student", async ({ page }) => {
    const a = await createConfirmedUser("switch-a", "Alpha Student");
    const b = await createConfirmedUser("switch-b", "Bravo Student");
    await signInViaForm(page, a.email, a.password, "/profile");
    await expectSignedInAs(page, "Alpha Student");
    await signOut(page);
    await signInViaForm(page, b.email, b.password, "/profile");
    await expectSignedInAs(page, "Bravo Student");
    expect(await page.content()).not.toContain("Alpha Student");
  });

  test("signing out in one tab updates the other tab", async ({ context }) => {
    const user = await createConfirmedUser("tabs", "Tabs Student");
    const first = await context.newPage();
    await signInViaForm(first, user.email, user.password, "/my-games");
    await expect(first).toHaveURL(/\/my-games$/);
    const second = await context.newPage();
    await second.goto("/my-games");
    await expectSignedInAs(second, "Tabs Student");

    await first.locator(SIDEBAR).getByRole("button", { name: "Sign out" }).click();
    await expect(first).toHaveURL(/signed_out=1/);
    // The other tab re-validates with the server and leaves the protected page.
    await expect(second).toHaveURL(/\/sign-in\?next=%2Fmy-games$/, { timeout: 10_000 });
  });
});

test.describe("sessions cannot be forged or outlive revocation", () => {
  test("a tampered session cookie is treated as signed out", async ({ page, context }) => {
    const victim = await createConfirmedUser("victim", "Victim Student");
    const attacker = await createConfirmedUser("attacker", "Attacker Student");
    await signInViaForm(page, attacker.email, attacker.password, "/my-games");
    await expectSignedInAs(page, "Attacker Student");

    const [cookie] = await authCookie(context);
    expect(cookie.value.startsWith("base64-")).toBe(true);
    const session = JSON.parse(Buffer.from(cookie.value.slice(7), "base64url").toString());
    const [h, p, s] = String(session.access_token).split(".");
    const claims = JSON.parse(Buffer.from(p, "base64url").toString());
    session.access_token = [h, Buffer.from(JSON.stringify({ ...claims, sub: victim.id })).toString("base64url"), s].join(".");
    session.refresh_token = "forged";
    await context.addCookies([{ ...cookie, value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}` }]);

    await page.goto("/my-games");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-games$/);
    await page.goto("/games");
    await expect(page.locator(SIDEBAR).getByText("Not signed in")).toBeVisible();
    expect(await page.content()).not.toContain("Victim Student");
  });

  test("a session revoked on the server is treated as signed out", async ({ page }) => {
    const user = await createConfirmedUser("revoke", "Revoked Student");
    await signInViaForm(page, user.email, user.password, "/my-games");
    await expectSignedInAs(page, "Revoked Student");
    await sql("delete from auth.sessions where user_id = $1", [user.id]);
    await page.goto("/my-games");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-games$/);
  });

  test("removing the cookie in the browser can't keep private pages", async ({ page, context }) => {
    const user = await createConfirmedUser("nocookie");
    await signInViaForm(page, user.email, user.password, "/profile");
    await expect(page).toHaveURL(/\/profile$/);
    await context.clearCookies();
    await page.reload();
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fprofile$/);
  });
});

test.describe("roles", () => {
  test("a student can't open the administrator page; an administrator can", async ({ page }) => {
    const student = await createConfirmedUser("student", "Plain Student");
    await signInViaForm(page, student.email, student.password, "/admin/reports");
    await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
    await expect(page.getByText("Content reporting and moderation is not available yet")).toHaveCount(0);

    const adminUser = await createConfirmedUser("admin", "Admin Person");
    await sql("select app_private.set_administrator($1, true)", [adminUser.email]);
    await signOut(page);
    await signInViaForm(page, adminUser.email, adminUser.password, "/admin/reports");
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
    await expect(page.locator(SIDEBAR).getByText("Signed in · Administrator")).toBeVisible();
  });

  test("D07: a missing profile is recreated on the next request", async ({ page }) => {
    const user = await createConfirmedUser("bootstrap", "Boot Strap");
    await sql("delete from public.profiles where id = $1", [user.id]);
    await signInViaForm(page, user.email, user.password, "/profile");
    await expectSignedInAs(page, "Boot Strap");
    expect(await sql("select 1 from public.profiles where id = $1", [user.id])).toHaveLength(1);
  });
});

test.describe("password reset", () => {
  test("request a link, open it, choose a new password, sign in with it", async ({ page }) => {
    const user = await createConfirmedUser("reset", "Reset Student");
    await page.goto("/forgot-password");
    await page.getByLabel("CPP email").fill(user.email);
    await page.getByRole("button", { name: "Email me a reset link" }).click();
    await expect(page.getByText(/if an account uses that address/i)).toBeVisible();

    const link = await emailLink(user.email, /reset your bronco pickup password/i);
    await page.goto(onTestServer(link));
    await page.getByRole("button", { name: "Continue to reset password" }).click();
    await expect(page).toHaveURL(/\/reset-password$/);

    const newPassword = e2ePassword();
    await page.getByLabel(/^New password/).fill(newPassword);
    await page.getByLabel("Confirm new password").fill(newPassword);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByText("Your password was changed.")).toBeVisible();

    await page.context().clearCookies();
    await signInViaForm(page, user.email, user.password, undefined, { expectFailure: true });
    await expect(page.locator("main").getByRole("alert")).toContainText("Email or password is incorrect.");
    await signInViaForm(page, user.email, newPassword, "/profile");
    await expect(page).toHaveURL(/\/profile$/);
  });

  test("the reset page is locked without a fresh recovery link, even when signed in", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByText("Open the link from your email first")).toBeVisible();
    await expect(page.getByLabel(/^New password/)).toHaveCount(0);

    const user = await createConfirmedUser("noreset");
    await signInViaForm(page, user.email, user.password);
    await expectSignedInAs(page, "E2E noreset");
    await page.goto("/reset-password");
    await expect(page.getByText("Open the link from your email first")).toBeVisible();
    await expect(page.getByLabel(/^New password/)).toHaveCount(0);
  });

  test("the same answer for an unknown address", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("CPP email").fill(e2eEmail("nobody"));
    await page.getByRole("button", { name: "Email me a reset link" }).click();
    await expect(page.getByText(/if an account uses that address/i)).toBeVisible();
  });
});

test.describe("account pages accessibility", () => {
  for (const route of ["/sign-in", "/register", "/forgot-password", "/reset-password", "/auth/confirm?token_hash=abcdefghij&type=email", "/auth/confirm"]) {
    test(`${route} has no critical/serious axe violations`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator("h1").first()).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(serious.map((v) => v.id)).toEqual([]);
    });
  }

  test("an error state has no axe violations and fields are labelled", async ({ page }) => {
    await page.goto("/register");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("main").getByRole("alert")).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);
    await expect(page.getByLabel("Display name")).toHaveAttribute("aria-invalid", "true");
  });

  test("sign-in works with the keyboard alone", async ({ page }) => {
    const user = await createConfirmedUser("keyboard", "Keyboard Student");
    await page.goto("/sign-in?next=%2Fprofile");
    await page.getByLabel("CPP email").click();
    await page.keyboard.type(user.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type(user.password);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/profile$/);
  });
});
