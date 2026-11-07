import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createConfirmedUser, e2eEmail, e2ePassword, emailLink, runId, sql, studentClient } from "./support/local-stack";

/**
 * Stage 7 join/leave (FR-08, FR-09; phase 08) through the production build against the local
 * Supabase stack. Every result on screen is checked against committed rows, after a reload or in
 * another account's session, so nothing here can pass on client state alone. Fixtures go through
 * the real create_game/join_game RPCs with the students' own sessions; SQL is used only to move a
 * start time, remove a game or read rows.
 */

type User = Awaited<ReturnType<typeof createConfirmedUser>>;
const T = `e2e${runId()}p`.toLowerCase();

const serious = (violations: { impact?: string | null; id: string; nodes: { target: unknown[] }[] }[]) =>
  violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
const axe = async (page: Page) => serious((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations);

function campusDate(days: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + days * 86_400_000),
  );
}

async function signIn(page: Page, user: { email: string; password: string }, next: string) {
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

let seq = 0;
async function createGame(organizer: User, label: string, maxPlayers: number): Promise<{ id: string; title: string }> {
  const title = `${T} ${label} ${++seq}`;
  const { data, error } = await (await studentClient(organizer)).rpc("create_game", {
    p_input: {
      title,
      sport: "basketball",
      description: "Browser test fixture. Not a real game.",
      local_date: campusDate(3),
      local_time: "18:00",
      timezone: "America/Los_Angeles",
      location: "bric",
      skill_level: "all_levels",
      atmosphere: "casual",
      max_players: maxPlayers,
    },
    p_request_id: randomUUID(),
  });
  if (error) throw new Error(`create_game: ${error.message}`);
  return { id: (data as { id: string }).id, title };
}

async function rpcJoin(user: User, gameId: string) {
  const { error } = await (await studentClient(user)).rpc("join_game", { p_game_id: gameId });
  if (error) throw new Error(`join_game: ${error.message}`);
}

async function members(gameId: string): Promise<string[]> {
  return (await sql<{ user_id: string }>("select user_id from public.participations where game_id = $1", [gameId])).map((r) => r.user_id).sort();
}

const main = (page: Page) => page.getByRole("main");
const availability = (page: Page) => main(page).getByRole("region", { name: "Availability" });
const players = (page: Page) => main(page).getByRole("list", { name: "Players" });
const joinButton = (page: Page) => availability(page).getByRole("button", { name: /Join this game/ });
const leaveButton = (page: Page) => availability(page).getByRole("button", { name: "Leave game" });
const leaveDialog = (page: Page) => page.getByRole("dialog", { name: "Leave this game?" });
const notice = (page: Page, title: string) => availability(page).getByRole("status").or(availability(page).getByRole("alert")).filter({ hasText: title });

async function expectCounts(page: Page, n: number, max: number) {
  await expect(availability(page).getByText(`${n} / ${max} players`)).toBeVisible();
}

async function confirmLeave(page: Page) {
  await leaveButton(page).click();
  await leaveDialog(page).getByRole("button", { name: "Leave game" }).click();
}

test.describe("Sprint 2 demo (separate accounts)", () => {
  test("register, set up a profile, create, discover with filters, view, join and leave", async ({ page, browser }) => {
    test.setTimeout(150_000);
    // 1. A new organizer registers and confirms from the local inbox.
    const email = e2eEmail("demo-org");
    const password = e2ePassword();
    await page.goto(`/register?next=${encodeURIComponent("/profile")}`);
    await page.getByLabel("Display name").fill("Demo Organizer");
    await page.getByLabel("CPP email").fill(email);
    await page.getByLabel(/^Password/).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Check your email" })).toBeVisible();
    const link = await emailLink(email, /confirm your bronco pickup account/i);
    await page.goto(`${link.pathname}${link.search}`);
    await page.getByRole("button", { name: "Confirm my email" }).click();
    await expect(page).toHaveURL(/\/profile$/);

    // 2. Profile.
    const profile = page.getByRole("form", { name: "Edit your profile" });
    await profile.getByLabel("Short bio").fill("Weeknight hoops organizer.");
    await profile.getByRole("checkbox", { name: "Basketball", exact: true }).check();
    await profile.getByLabel("Basketball level").selectOption("intermediate");
    await profile.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Profile saved." })).toBeVisible();

    // 3. Create a game through the form.
    const title = `${T} Demo Hoops`;
    await page.goto("/games/new");
    const form = page.getByRole("form", { name: "Create a game" });
    await form.getByLabel(/^Game title/).fill(title);
    await form.getByLabel(/^Sport/).selectOption({ label: "Basketball" });
    await form.getByLabel(/^Maximum players/).fill("4");
    await form.getByLabel(/^Description/).fill("Demo run. Not a real game.");
    await form.getByLabel(/^Date/).fill(campusDate(2));
    await form.getByLabel(/^Start time/).fill("19:00");
    await form.getByLabel(/^CPP location/).selectOption({ label: "BRIC" });
    await form.getByRole("button", { name: "Publish game" }).click();
    await expect(main(page).getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
    const gameId = /\/games\/([0-9a-f-]{36})/.exec(page.url())![1];
    await expectCounts(page, 1, 4);

    // 4. A second student discovers it with a search and a filter, and views it.
    const player = await createConfirmedUser("demo-player", "Demo Player");
    const p = await newSession(browser, player, `/games?q=${T}+demo&sport=basketball`);
    const results = p.getByRole("list", { name: "Upcoming games" });
    const card = results.getByRole("listitem").filter({ hasText: title });
    await expect(card.getByText("1 of 4 players")).toBeVisible();
    await card.getByRole("link", { name: /View game/ }).click();
    await expect(main(p).getByRole("heading", { level: 1, name: title })).toBeVisible();

    // 5. Join: confirmed only after the server answers; roster, counts and status update.
    await joinButton(p).click();
    await expect(notice(p, "You're in")).toContainText("2 of 4 players");
    await expect(players(p)).toContainText("Demo Player (you)");
    await expectCounts(p, 2, 4);
    await expect(leaveButton(p)).toBeVisible();
    expect(await members(gameId)).toHaveLength(2);

    // Discovery shows the committed count; the organizer sees the new player.
    await main(p).getByRole("link", { name: "Back to games" }).click();
    await expect(card.getByText("2 of 4 players")).toBeVisible();
    await page.reload();
    await expect(players(page)).toContainText("Demo Player");
    await expectCounts(page, 2, 4);

    // 6. Leave (after a confirmation): the spot is freed everywhere.
    await card.getByRole("link", { name: /View game/ }).click();
    await confirmLeave(p);
    await expect(notice(p, "You left this game")).toBeVisible();
    await expect(players(p)).not.toContainText("Demo Player");
    await expectCounts(p, 1, 4);
    await expect(joinButton(p)).toBeVisible();
    await page.reload();
    await expect(players(page)).not.toContainText("Demo Player");
    await expectCounts(page, 1, 4);
    expect(await members(gameId)).toHaveLength(1);
    await p.context().close();
  });
});

test.describe("join and leave (FR-08, FR-09)", () => {
  let organizer: User;
  let student: User;
  test.beforeEach(async () => {
    organizer = await createConfirmedUser("part-org", "E2E Part Organizer");
    student = await createConfirmedUser("part-student", "E2E Part Student");
  });

  test("a game that filled after the page loaded: Join says so, adds no one, and shows Full", async ({ page }) => {
    const game = await createGame(organizer, "Filling", 2);
    await signIn(page, student, `/games/${game.id}`);
    await expect(joinButton(page)).toBeEnabled();
    await rpcJoin(await createConfirmedUser("part-other", "E2E Other"), game.id); // takes the last spot meanwhile

    await joinButton(page).click();
    await expect(notice(page, "This game is full")).toContainText("You weren't added.");
    await expect(availability(page).getByRole("button", { name: "Game is full" })).toBeDisabled();
    await expectCounts(page, 2, 2);
    await expect(players(page)).not.toContainText("E2E Part Student");
    expect(await members(game.id)).not.toContain(student.id);
  });

  test("joined or left in another tab: the stale button is an unchanged success", async ({ page, browser }) => {
    const game = await createGame(organizer, "Two tabs", 6);
    await signIn(page, student, `/games/${game.id}`);
    const other = await newSession(browser, student, `/games/${game.id}`);

    await joinButton(other).click();
    await expect(notice(other, "You're in")).toBeVisible();
    await joinButton(page).click(); // this tab still shows Join
    await expect(notice(page, "You're already on the player list")).toBeVisible();
    await expect(leaveButton(page)).toBeVisible();
    expect((await members(game.id)).filter((id) => id === student.id)).toHaveLength(1);

    await confirmLeave(other);
    await expect(notice(other, "You left this game")).toBeVisible();
    await confirmLeave(page); // this tab still shows Leave
    await expect(notice(page, "You weren't on the player list")).toBeVisible();
    await expect(joinButton(page)).toBeVisible();
    expect(await members(game.id)).not.toContain(student.id);
    await other.context().close();
  });

  test("a game that started or was removed after the page loaded refuses the join", async ({ page }) => {
    const started = await createGame(organizer, "Kickoff", 6);
    const removed = await createGame(organizer, "Removed", 6);
    await signIn(page, student, `/games/${started.id}`);
    await expect(joinButton(page)).toBeVisible();
    await sql("update public.games set starts_at = now() - interval '1 minute' where id = $1", [started.id]);
    await joinButton(page).click();
    await expect(notice(page, "This game has started")).toBeVisible();
    await expect(availability(page).getByText("This game has started. It can no longer be edited, joined or left.")).toBeVisible();
    await expect(joinButton(page)).toHaveCount(0);
    expect(await members(started.id)).not.toContain(student.id);

    await page.goto(`/games/${removed.id}`);
    await expect(joinButton(page)).toBeVisible();
    await sql("update public.games set status = 'removed', removed_at = now(), removed_by = organizer_id where id = $1", [removed.id]);
    await joinButton(page).click();
    await expect(main(page).getByRole("heading", { name: "This game isn't available" })).toBeVisible();
    expect(await members(removed.id)).not.toContain(student.id);
  });

  test("a member can't leave after the start", async ({ page }) => {
    const game = await createGame(organizer, "Leave late", 6);
    await rpcJoin(student, game.id);
    await signIn(page, student, `/games/${game.id}`);
    await sql("update public.games set starts_at = now() - interval '1 minute' where id = $1", [game.id]);
    await confirmLeave(page);
    await expect(notice(page, "This game has started")).toContainText("you're still on the player list");
    expect(await members(game.id)).toContain(student.id);
  });

  test("visitors sign in from the game and come back to join it", async ({ page }) => {
    const game = await createGame(organizer, "Visitor", 6);
    await page.goto(`/games/${game.id}`);
    await expect(joinButton(page)).toHaveCount(0);
    await availability(page).getByRole("link", { name: /Sign in to join/ }).click();
    await page.getByLabel("CPP email").fill(student.email);
    await page.getByLabel(/^Password/).fill(student.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/games/${game.id}$`));
    await joinButton(page).click();
    await expect(notice(page, "You're in")).toBeVisible();
    expect(await members(game.id)).toContain(student.id);
  });

  test("the organizer is hosting: no join or leave, edit stays", async ({ page }) => {
    const game = await createGame(organizer, "Hosting", 6);
    await signIn(page, organizer, `/games/${game.id}`);
    await expect(availability(page).getByText(/You're hosting this game/)).toBeVisible();
    await expect(availability(page).getByRole("link", { name: /Edit game/ })).toBeVisible();
    await expect(joinButton(page)).toHaveCount(0);
    await expect(leaveButton(page)).toHaveCount(0);
    await expect(players(page)).toContainText("E2E Part Organizer · Organizer (you)");
  });

  test("a double click sends one request and adds one membership", async ({ page }) => {
    const game = await createGame(organizer, "Double click", 6);
    await signIn(page, student, `/games/${game.id}`);
    let actions = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"]) actions++;
    });
    await joinButton(page).dblclick();
    await expect(notice(page, "You're in")).toBeVisible();
    expect(actions).toBe(1);
    expect(await members(game.id)).toEqual([organizer.id, student.id].sort());
  });

  test("a lost response is reported as unconfirmed; joining again is safe", async ({ page }) => {
    const game = await createGame(organizer, "Lost response", 6);
    await signIn(page, student, `/games/${game.id}`);
    // The join reaches the server and commits, but the browser never gets the answer.
    await page.route(`**/games/${game.id}`, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      await route.fetch();
      await route.abort("connectionreset");
    });
    await joinButton(page).click();
    await expect(notice(page, "Join not confirmed")).toContainText("you won't be added twice");
    await expect(notice(page, "You're in")).toHaveCount(0);
    expect(await members(game.id)).toContain(student.id);

    await page.unroute(`**/games/${game.id}`);
    await joinButton(page).click();
    await expect(notice(page, "You're already on the player list")).toBeVisible();
    await expect(leaveButton(page)).toBeVisible();
    expect((await members(game.id)).filter((id) => id === student.id)).toHaveLength(1);
  });

  test("works with the keyboard alone and passes axe in every state", async ({ page }) => {
    const game = await createGame(organizer, "Keyboard", 6);
    await signIn(page, student, `/games/${game.id}`);
    await expect(main(page).getByRole("heading", { level: 1, name: game.title })).toBeVisible();
    await expect(page).toHaveTitle(/Game details/); // metadata streams in after the first paint
    expect(await axe(page)).toEqual([]);

    /** Press Tab until `target` itself has focus. */
    const tabTo = async (target: Locator) => {
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press("Tab");
        if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
      }
      throw new Error("could not reach the control with Tab");
    };

    await tabTo(joinButton(page));
    await page.keyboard.press("Enter");
    const joined = notice(page, "You're in");
    await expect(joined).toBeVisible();
    await expect(joined.locator("xpath=..")).toBeFocused();
    expect(await axe(page)).toEqual([]);

    // Escape cancels the confirmation without leaving.
    await tabTo(leaveButton(page));
    await page.keyboard.press("Enter");
    await expect(leaveDialog(page)).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(leaveDialog(page)).toHaveCount(0);
    await expect(leaveButton(page)).toBeFocused();
    expect(await members(game.id)).toContain(student.id);

    await page.keyboard.press("Enter");
    await expect(leaveDialog(page)).toBeVisible();
    await tabTo(leaveDialog(page).getByRole("button", { name: "Leave game" })); // Close → Stay in the game → Leave game
    await page.keyboard.press("Enter");
    await expect(notice(page, "You left this game")).toBeVisible();
    expect(await members(game.id)).not.toContain(student.id);
    expect(await axe(page)).toEqual([]);
  });
});

test.describe("layout (NFR-01)", () => {
  for (const width of [375, 768, 1024, 1440]) {
    test(`join result and leave dialog have no horizontal overflow at ${width}px`, async ({ page }) => {
      const organizer = await createConfirmedUser("part-layout-org");
      const student = await createConfirmedUser("part-layout");
      const game = await createGame(organizer, "Layout Supercalifragilistic-extra-long-pickup-title-that-wraps", 6);
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, student, `/games/${game.id}`);
      await joinButton(page).click();
      await expect(notice(page, "You're in")).toBeVisible();
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      await leaveButton(page).click();
      await expect(leaveDialog(page)).toBeVisible();
      expect(await overflow()).toBeLessThanOrEqual(0);
      const box = await leaveDialog(page).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    });
  }
});
