import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { createConfirmedUser, sql } from "./support/local-stack";

type User = Awaited<ReturnType<typeof createConfirmedUser>>;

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

async function signOut(page: Page) {
  await page.locator("aside").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in\?signed_out=1$/);
}

async function newSession(browser: Browser, user: User, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, user, next);
  return page;
}

async function createGame(page: Page, title: string): Promise<string> {
  await page.goto("/games/new");
  const form = page.getByRole("form", { name: "Create a game" });
  await form.getByLabel(/^Game title/).fill(title);
  await form.getByLabel(/^Sport/).selectOption({ label: "Basketball" });
  await form.getByLabel(/^Maximum players/).fill("4");
  await form.getByLabel(/^Description/).fill("Acceptance workflow fixture. Not a real game.");
  await form.getByLabel(/^Date/).fill(campusDate(3));
  await form.getByLabel(/^Start time/).fill("17:30");
  await form.getByLabel(/^CPP location/).selectOption({ label: "BRIC" });
  await form.getByRole("button", { name: "Publish game" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
  const gameId = /\/games\/([0-9a-f-]{36})/.exec(page.url())?.[1];
  if (!gameId) throw new Error("created game URL did not contain a game id");
  return gameId;
}

async function discoverAndJoin(page: Page, title: string) {
  await page.goto("/games");
  const search = page.getByRole("searchbox", { name: "Search games" });
  await search.fill(title);
  await search.press("Enter");
  const card = page.getByRole("article").filter({ hasText: title });
  await expect(card).toHaveCount(1);
  await card.getByRole("link", { name: new RegExp(`View game.*${title}`) }).click();
  await page.getByRole("button", { name: "Join this game", exact: true }).click();
  await expect(page.getByText("You're on the player list", { exact: true })).toBeVisible();
}

async function reportMessage(page: Page, body: string, reason: string) {
  await page.getByRole("listitem").filter({ hasText: body }).getByRole("button", { name: "Report" }).click();
  const dialog = page.getByRole("dialog", { name: "Report this message" });
  await dialog.getByLabel(/^Reason/).fill(reason);
  await dialog.getByRole("button", { name: "Submit report" }).click();
  await expect(dialog.getByText("Report submitted")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
}

async function sendMessage(page: Page, body: string) {
  await page.getByLabel("Message players").fill(body);
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: body })).toBeVisible();
  await expect(page.getByLabel("Message players")).toHaveValue("");
}

async function count(text: string, params: unknown[]): Promise<number> {
  return Number((await sql<{ n: string }>(text, params))[0].n);
}

/**
 * NFR-08: the primary workflow with three student accounts, committed rows checked at each step,
 * account switches through sign-out, and the administrator report/removal flow (phase prompt 12, step 2).
 * Run 20 times in a row with: npx playwright test e2e/acceptance.spec.ts --repeat-each=20 --workers=1
 */
test("three-account create, discover, join, message, My Games, report and leave workflow", async ({ browser }) => {
  test.setTimeout(120_000);
  const organizer = await createConfirmedUser("accept-org", "Acceptance Organizer");
  const playerA = await createConfirmedUser("accept-player-a", "Acceptance Player A");
  const playerB = await createConfirmedUser("accept-player-b", "Acceptance Player B");
  const admin = await createConfirmedUser("accept-admin", "Acceptance Admin");
  await sql("select app_private.set_administrator($1, true)", [admin.email]);
  const title = `Acceptance ${randomUUID().slice(0, 8)} ${randomBytes(2).toString("hex")}`;

  const organizerPage = await newSession(browser, organizer, "/games/new");
  const playerAPage = await newSession(browser, playerA, "/games");
  const playerBPage = await newSession(browser, playerB, "/games");

  // Create and discover/join.
  const gameId = await createGame(organizerPage, title);
  expect(await count("select count(*) as n from public.games g join auth.users u on u.id = g.organizer_id where g.id = $1 and g.title = $2 and u.email = $3", [gameId, title, organizer.email])).toBe(1);
  await discoverAndJoin(playerAPage, title);
  await discoverAndJoin(playerBPage, title);
  expect(await count("select count(*) as n from public.participations where game_id = $1", [gameId])).toBe(3);

  // Message: everyone in the room sees the organizer's message; the organizer's open room gets the reply by polling.
  await organizerPage.goto(`/games/${gameId}/room`);
  const hello = `Acceptance hello ${randomUUID().slice(0, 8)}`;
  await sendMessage(organizerPage, hello);
  await playerAPage.goto(`/games/${gameId}/room`);
  await expect(playerAPage.getByRole("listitem").filter({ hasText: hello })).toBeVisible({ timeout: 8_000 });
  await playerBPage.goto(`/games/${gameId}/room`);
  await expect(playerBPage.getByRole("listitem").filter({ hasText: hello })).toBeVisible({ timeout: 8_000 });
  const reply = `Acceptance reply ${randomUUID().slice(0, 8)}`;
  await sendMessage(playerAPage, reply);
  await expect(organizerPage.getByRole("listitem").filter({ hasText: reply })).toBeVisible({ timeout: 10_000 });
  const messages = await sql<{ body: string; email: string }>(
    "select m.body, u.email from public.messages m join auth.users u on u.id = m.author_id where m.game_id = $1 order by m.created_at",
    [gameId],
  );
  expect(messages).toEqual([{ body: hello, email: organizer.email }, { body: reply, email: playerA.email }]);

  // My Games for both players.
  for (const page of [playerAPage, playerBPage]) {
    await page.goto("/my-games");
    await expect(page.getByRole("article").filter({ hasText: title })).toBeVisible();
  }

  // Account switches in one browser: each account sees its own schedule, never the previous one's.
  const outsider = await createConfirmedUser("accept-outsider", "Acceptance Outsider");
  const switcher = await newSession(browser, playerA, "/my-games");
  await expect(switcher.getByRole("article").filter({ hasText: title })).toBeVisible();
  await signOut(switcher);
  await signIn(switcher, outsider, "/my-games");
  await expect(switcher.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(switcher.getByRole("article").filter({ hasText: title })).toHaveCount(0);
  await signOut(switcher);
  await signIn(switcher, playerB, "/my-games");
  await expect(switcher.getByRole("article").filter({ hasText: title })).toBeVisible();
  await switcher.context().close();

  // Report and removal: player B reports player A's reply; an administrator removes it; it leaves the open rooms.
  await playerBPage.goto(`/games/${gameId}/room`);
  const reason = `Acceptance report ${randomUUID().slice(0, 8)}`;
  await reportMessage(playerBPage, reply, reason);
  const adminPage = await newSession(browser, admin, "/admin/reports");
  await adminPage.getByRole("listitem").filter({ hasText: reason }).getByRole("button", { name: "Review" }).click();
  const review = adminPage.getByRole("dialog", { name: "Review report" });
  await expect(review.getByText(reply)).toBeVisible();
  await review.getByRole("button", { name: "Remove content" }).click();
  await expect(adminPage.getByText(reason)).toHaveCount(0);
  await expect(organizerPage.getByRole("listitem").filter({ hasText: reply })).toHaveCount(0, { timeout: 10_000 });
  await expect(playerBPage.getByRole("listitem").filter({ hasText: reply })).toHaveCount(0, { timeout: 10_000 });
  await expect(organizerPage.getByRole("listitem").filter({ hasText: hello })).toBeVisible();
  expect(await sql<{ status: string }>("select status from public.reports where reason = $1", [reason])).toEqual([{ status: "removed" }]);
  expect(await count("select count(*) as n from public.messages where game_id = $1 and body = $2 and removed_at is not null", [gameId, reply])).toBe(1);

  // Both players leave; only the organizer remains and the rooms close to the players.
  for (const page of [playerAPage, playerBPage]) {
    await page.goto(`/games/${gameId}`);
    await page.getByRole("button", { name: "Leave game", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Leave this game?" });
    await dialog.getByRole("button", { name: "Leave game", exact: true }).click();
    await expect(page.getByText(/You left this game/)).toBeVisible();
  }
  expect(await count("select count(*) as n from public.participations where game_id = $1", [gameId])).toBe(1);

  for (const page of [organizerPage, playerAPage, playerBPage, adminPage]) await page.context().close();
});
