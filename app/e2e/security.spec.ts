import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createConfirmedUser, runId, sql, stack, studentClient } from "./support/local-stack";

/**
 * Stage 9 security review (NFR-06; phase 12 step 7, initial-release scope) at the HTTP level of the
 * production build. The database-level bypass matrix (RLS, RPC grants, forged JWTs, direct table
 * writes, storage) is in tests/db/; these tests cover what only the running app can show:
 *  - cache isolation: personalized responses (including the game room and the administrator page,
 *    added in Stage 13) are never shared-cacheable, and nothing one student sees is served to
 *    another student or a visitor;
 *  - auth expiry: a session that ends while pages are open can't write anything;
 *  - secret handling: no script the browser loads contains the secret key or its name.
 */

type User = Awaited<ReturnType<typeof createConfirmedUser>>;
const T = `e2e${runId()}s`.toLowerCase();

function campusDate(days: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + days * 86_400_000),
  );
}

async function signIn(page: Page, user: User, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("CPP email").fill(user.email);
  await page.getByLabel(/^Password/).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 15_000 });
}

async function newSession(browser: Browser, user: User, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, user, next);
  return page;
}

async function createGame(organizer: User, title: string): Promise<string> {
  const { data, error } = await (await studentClient(organizer)).rpc("create_game", {
    p_input: {
      title,
      sport: "tennis",
      description: "Security check fixture. Not a real game.",
      local_date: campusDate(5),
      local_time: "16:00",
      timezone: "America/Los_Angeles",
      location: "tennis_courts",
      skill_level: "all_levels",
      max_players: 4,
    },
    p_request_id: randomUUID(),
  });
  if (error) throw new Error(`create_game: ${error.message}`);
  return (data as { id: string }).id;
}

test.describe("cache isolation", () => {
  test("personalized pages are private/no-store, also as RSC payloads, and never reach another account", async ({ browser }) => {
    const host = await createConfirmedUser("sec-host", `Secret Host ${T}`);
    const other = await createConfirmedUser("sec-other", "Other Student");
    const title = `${T} Private schedule`;
    const gameId = await createGame(host, title);
    // Stage 13: the game room and the administrator page are personalized too.
    const secretMessage = `${T} room-only message`;
    const sent = await (await studentClient(host)).rpc("send_message", { p_game_id: gameId, p_body: secretMessage, p_request_id: randomUUID() });
    if (sent.error) throw new Error(`send_message: ${sent.error.message}`);

    const hostPage = await newSession(browser, host, "/my-games");
    await expect(hostPage.getByRole("main").getByRole("article").filter({ hasText: title })).toHaveCount(1);
    const personalized = ["/games", `/games/${gameId}`, `/games/${gameId}/edit`, "/games/new", "/my-games", "/my-games?view=hosting", "/profile", `/games/${gameId}/room`, "/admin/reports"];
    for (const path of personalized) {
      for (const rsc of [false, true]) {
        // A bare RSC request is first sent to ?_rsc (Next's cache-busting redirect); follow it.
        const res = await hostPage.request.get(path, { headers: rsc ? { RSC: "1" } : {}, ...(rsc ? {} : { maxRedirects: 0 }) });
        expect(res.status(), `${path}${rsc ? " (RSC)" : ""}`).toBe(200);
        if (rsc) expect(res.headers()["content-type"]).toContain("text/x-component");
        const cc = res.headers()["cache-control"] ?? "";
        expect(cc, `${path}${rsc ? " (RSC)" : ""} cache-control`).toMatch(/private|no-store/);
        expect(cc, `${path}${rsc ? " (RSC)" : ""} cache-control`).not.toMatch(/public|s-maxage/);
      }
    }

    // Right after the host's requests, another student and a visitor ask for the same URLs: nothing
    // of the host's (name, schedule, edit form) comes back from any server-side cache.
    const otherPage = await newSession(browser, other, "/my-games");
    const mine = await (await otherPage.request.get("/my-games")).text();
    expect(mine).not.toContain(title);
    expect(mine).not.toContain(host.displayName);
    const edit = await (await otherPage.request.get(`/games/${gameId}/edit`)).text();
    expect(edit).not.toContain('name="version"');
    const otherRoom = await (await otherPage.request.get(`/games/${gameId}/room`)).text();
    expect(otherRoom).toContain("Participants only");
    expect(otherRoom).not.toContain(secretMessage);
    const visitor = await (await browser.newContext()).newPage();
    const details = await (await visitor.request.get(`/games/${gameId}`)).text();
    expect(details).toContain(title); // public game facts
    expect(details).not.toContain(host.displayName); // organizer and roster are for signed-in students (A03)
    const visitorMine = await visitor.request.get("/my-games", { maxRedirects: 0 });
    expect(visitorMine.status()).toBe(307);
    expect(await visitorMine.text()).not.toContain(title);
    const visitorRoom = await visitor.request.get(`/games/${gameId}/room`, { maxRedirects: 0 });
    expect(visitorRoom.status()).toBe(307);
    expect(await visitorRoom.text()).not.toContain(secretMessage);

    for (const p of [hostPage, otherPage, visitor]) await p.context().close();
  });
});

/** The form says the session ended, or the tab has already been sent to sign-in (protected page). */
async function expectSignedOut(page: Page) {
  await expect
    .poll(async () => /\/sign-in\?next=/.test(page.url()) || (await page.getByText(/Your session has ended/).isVisible().catch(() => false)), { timeout: 10_000 })
    .toBe(true);
}

test.describe("auth expiry while pages are open", () => {
  test("join, create, edit and profile save are refused after the session ends, and nothing is written", async ({ browser }) => {
    const student = await createConfirmedUser("sec-expiry", "Expiring Student");
    const host = await createConfirmedUser("sec-expiry-host");
    const otherGame = await createGame(host, `${T} Expiry join`);
    const ownGame = await createGame(student, `${T} Expiry own`);

    // One browser context per page: within one browser the app's tab sync (AuthSync) would reload
    // the other tabs as soon as one of them notices the sign-out, before a stale form could be sent.
    // Separate contexts keep each page stale, which is the case the server alone must refuse.
    const details = await newSession(browser, student, `/games/${otherGame}`);
    const create = await newSession(browser, student, "/games/new");
    const edit = await newSession(browser, student, `/games/${ownGame}/edit`);
    const profile = await newSession(browser, student, "/profile");
    await expect(profile.getByRole("form", { name: "Edit your profile" })).toBeVisible();

    // The session ends on the server (expiry, sign-out elsewhere, admin sign-out); the pages stay open.
    await sql("delete from auth.sessions where user_id = $1", [student.id]);

    const availability = details.getByRole("main").getByRole("region", { name: "Availability" });
    await availability.getByRole("button", { name: /Join this game/ }).click();
    // Either the refusal is shown, or the page has already re-rendered as signed out (the refused
    // action also clears the dead session cookie, and AuthSync then reloads the tab). Both can be on
    // screen for a moment, hence first().
    await expect(availability.getByRole("alert").filter({ hasText: "You're signed out" }).or(availability.getByRole("link", { name: "Sign in to join" })).first()).toBeVisible();

    const createForm = create.getByRole("form", { name: "Create a game" });
    await createForm.getByLabel(/^Game title/).fill(`${T} After expiry`);
    await createForm.getByLabel(/^Sport/).selectOption({ label: "Basketball" });
    await createForm.getByLabel(/^Description/).fill("Should never be saved.");
    await createForm.getByLabel(/^Date/).fill(campusDate(6));
    await createForm.getByLabel(/^Start time/).fill("18:00");
    await createForm.getByLabel(/^CPP location/).selectOption({ label: "BRIC" });
    await createForm.getByRole("button", { name: "Publish game" }).click();
    await expectSignedOut(create);

    const editForm = edit.getByRole("form", { name: "Edit game" });
    await editForm.getByLabel(/^Game title/).fill(`${T} Edited after expiry`);
    await editForm.getByRole("button", { name: "Save changes" }).click();
    await expectSignedOut(edit);

    const profileForm = profile.getByRole("form", { name: "Edit your profile" });
    await profileForm.getByLabel("Display name").fill("Changed After Expiry");
    await profileForm.getByRole("button", { name: "Save profile" }).click();
    await expectSignedOut(profile);

    expect(await sql("select 1 from public.participations where game_id = $1 and user_id = $2", [otherGame, student.id])).toHaveLength(0);
    expect(await sql("select 1 from public.games where organizer_id = $1 and title like $2", [student.id, "%after expiry%"])).toHaveLength(0);
    expect(await sql("select 1 from public.games where id = $1 and title like $2", [ownGame, "%Edited after expiry%"])).toHaveLength(0);
    expect((await sql<{ display_name: string }>("select display_name from public.profiles where id = $1", [student.id]))[0].display_name).toBe("Expiring Student");

    // And every protected page now asks for sign-in again.
    await details.goto("/my-games");
    await expect(details).toHaveURL(/\/sign-in\?next=%2Fmy-games$/);
    for (const p of [details, create, edit, profile]) await p.context().close();
  });
});

test.describe("secret handling", () => {
  test("no script the browser loads contains the secret key, its name or a secret-key prefix", async ({ browser }) => {
    const user = await createConfirmedUser("sec-bundle");
    const gameId = await createGame(user, `${T} Bundle`);
    const page = await (await browser.newContext()).newPage();
    const scripts = new Set<string>();
    page.on("response", (res) => {
      if ((res.headers()["content-type"] ?? "").includes("javascript")) scripts.add(res.url());
    });
    for (const path of ["/games", "/register", "/forgot-password"]) await page.goto(path);
    await signIn(page, user, "/my-games");
    for (const path of ["/profile", "/games/new", `/games/${gameId}`, `/games/${gameId}/edit`, "/my-games?view=hosting"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }
    expect(scripts.size).toBeGreaterThan(5);
    const secret = stack().SECRET_KEY;
    for (const url of scripts) {
      const body = await (await page.request.get(url)).text();
      expect(body.includes(secret), url).toBe(false);
      expect(body, url).not.toContain("SUPABASE_SECRET_KEY");
      expect(body, url).not.toMatch(/sb_secret_[A-Za-z0-9_-]{10,}/);
      expect(body, url).not.toContain("LOCAL_SEED_PASSWORD");
    }
    // The HTML of every page carries only the browser-safe publishable key, if any key at all.
    const html = await (await page.request.get("/my-games")).text();
    expect(html.includes(secret)).toBe(false);
    await page.context().close();
  });
});
