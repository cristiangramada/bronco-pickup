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

test("three-account create, discover, join, message and My Games workflow", async ({ browser }) => {
  test.setTimeout(120_000);
  const organizer = await createConfirmedUser("accept-org", "Acceptance Organizer");
  const playerA = await createConfirmedUser("accept-player-a", "Acceptance Player A");
  const playerB = await createConfirmedUser("accept-player-b", "Acceptance Player B");
  const title = `Acceptance ${randomUUID().slice(0, 8)} ${randomBytes(2).toString("hex")}`;

  const organizerPage = await newSession(browser, organizer, "/games/new");
  const playerAPage = await newSession(browser, playerA, "/games");
  const playerBPage = await newSession(browser, playerB, "/games");
  const switcher = await newSession(browser, playerA, "/my-games");

  const gameId = await createGame(organizerPage, title);
  await discoverAndJoin(playerAPage, title);
  await discoverAndJoin(playerBPage, title);

  await organizerPage.goto(`/games/${gameId}/room`);
  const body = `Acceptance message ${randomUUID().slice(0, 8)}`;
  await organizerPage.getByLabel("Message players").fill(body);
  await organizerPage.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(organizerPage.getByText(body, { exact: true })).toBeVisible();
  await playerAPage.goto(`/games/${gameId}/room`);
  await expect(playerAPage.getByText(body, { exact: true })).toBeVisible({ timeout: 8_000 });
  await playerBPage.goto(`/games/${gameId}/room`);
  await expect(playerBPage.getByText(body, { exact: true })).toBeVisible({ timeout: 8_000 });

  await playerAPage.goto("/my-games");
  await expect(playerAPage.getByRole("article").filter({ hasText: title })).toBeVisible();
  await playerBPage.goto("/my-games");
  await expect(playerBPage.getByRole("article").filter({ hasText: title })).toBeVisible();

  // Account switching is part of the acceptance run: no previous schedule may survive sign-out.
  await expect(switcher.getByRole("article").filter({ hasText: title })).toBeVisible();
  await signOut(switcher);
  await signIn(switcher, playerB, "/my-games");
  await expect(switcher.getByRole("article").filter({ hasText: title })).toBeVisible();
  await signOut(switcher);
  await signIn(switcher, playerA, "/my-games");
  await expect(switcher.getByRole("article").filter({ hasText: title })).toBeVisible();

  for (const page of [playerAPage, playerBPage]) {
    await page.goto(`/games/${gameId}`);
    await page.getByRole("button", { name: "Leave game", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Leave this game?" });
    await dialog.getByRole("button", { name: "Leave game", exact: true }).click();
    await expect(page.getByText(/You left this game/)).toBeVisible();
  }
  await expect.poll(async () => (await sql<{ n: string }>("select count(*) as n from public.participations where game_id = $1", [gameId]))[0].n).toBe("1");

  await organizerPage.context().close();
  await playerAPage.context().close();
  await playerBPage.context().close();
  await switcher.context().close();
});
