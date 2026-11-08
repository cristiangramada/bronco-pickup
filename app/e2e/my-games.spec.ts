import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createConfirmedUser, runId, sql, studentClient } from "./support/local-stack";

/**
 * Stage 8 My Games (FR-11; phase 09) through the production build against the local Supabase stack.
 * What the page shows is compared with committed rows, with game details and with discovery, and
 * page changes are reached by clicking the app's own links (client navigation), so a stale router
 * cache would fail these tests. Fixtures go through the real create_game/join_game RPCs with the
 * students' own sessions; SQL only moves a start time, removes a game or reads rows.
 */

type User = Awaited<ReturnType<typeof createConfirmedUser>>;
const T = `e2e${runId()}m`.toLowerCase();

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
async function createGame(organizer: User, label: string, opts: { day?: number; time?: string; maxPlayers?: number } = {}): Promise<{ id: string; title: string }> {
  const title = `${T} ${label} ${++seq}`;
  const { data, error } = await (await studentClient(organizer)).rpc("create_game", {
    p_input: {
      title,
      sport: "volleyball",
      description: "Browser test fixture. Not a real game.",
      local_date: campusDate(opts.day ?? 3),
      local_time: opts.time ?? "18:00",
      timezone: "America/Los_Angeles",
      location: "bric",
      skill_level: "all_levels",
      atmosphere: "casual",
      max_players: opts.maxPlayers ?? 6,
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

/** The committed schedule: future active games the user organizes or belongs to, discovery order. */
async function committedSchedule(userId: string): Promise<string[]> {
  return (
    await sql<{ id: string }>(
      `select g.id from public.games g
        where g.status = 'active' and g.starts_at > now()
          and (g.organizer_id = $1 or exists (select 1 from public.participations p where p.game_id = g.id and p.user_id = $1))
        order by g.starts_at, g.id`,
      [userId],
    )
  ).map((r) => r.id);
}

const main = (page: Page) => page.getByRole("main");
const sidebarLink = (page: Page, name: string) => page.locator("aside").getByRole("link", { name, exact: true });
const myList = (page: Page) => main(page).getByRole("list", { name: /Your upcoming games|Games you're hosting/ });
const row = (page: Page, title: string): Locator => myList(page).getByRole("listitem").filter({ hasText: title });
/** Auto-retrying: the rows' titles, in order, are exactly these. */
const expectTitles = (page: Page, titles: string[]) => expect(myList(page).getByRole("heading", { level: 3 })).toHaveText(titles);
const views = (page: Page) => main(page).getByRole("navigation", { name: "My Games views" });

/** Client-side navigation through the sidebar, then wait for the schedule to render. */
async function openMyGames(page: Page) {
  await sidebarLink(page, "My Games").click();
  await expect(page).toHaveURL(/\/my-games$/);
  await expect(main(page).getByRole("heading", { level: 1, name: "My Games" })).toBeVisible();
  await expect(main(page).locator("#my-games-count")).toBeVisible();
}

async function expectRowCounts(page: Page, title: string, n: number, max: number) {
  await expect(row(page, title)).toContainText(`${n} of ${max} players`);
}

test.describe("My Games through the app (FR-11)", () => {
  test("create, join, leave: each student's My Games follows committed membership straight away", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const organizer = await createConfirmedUser("mg-org", "Maya Organizer");
    await signIn(page, organizer, "/my-games");
    // Visited first, so a cached copy of the empty page exists in the router when we come back.
    await expect(main(page).getByRole("heading", { name: "Your schedule is wide open" })).toBeVisible();
    expect(await axe(page)).toEqual([]);

    // Create through the form, then reach My Games by the sidebar link.
    const title = `${T} Sunset Volleyball`;
    await sidebarLink(page, "Create a Game").click();
    const form = page.getByRole("form", { name: "Create a game" });
    await form.getByLabel(/^Game title/).fill(title);
    await form.getByLabel(/^Sport/).selectOption({ label: "Volleyball" });
    await form.getByLabel(/^Maximum players/).fill("4");
    await form.getByLabel(/^Description/).fill("Browser test. Not a real game.");
    await form.getByLabel(/^Date/).fill(campusDate(2));
    await form.getByLabel(/^Start time/).fill("17:30");
    await form.getByLabel(/^CPP location/).selectOption({ label: "BRIC" });
    await form.getByRole("button", { name: "Publish game" }).click();
    await expect(main(page).getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
    const gameId = /\/games\/([0-9a-f-]{36})/.exec(page.url())![1];

    await openMyGames(page);
    await expect(main(page).getByText("1 upcoming game")).toBeVisible();
    await expect(row(page, title).getByText("Hosting", { exact: true })).toBeVisible();
    await expect(row(page, title)).toContainText("1 of 4 players · 3 spots left · Hosted by you");
    await expect(row(page, title)).toContainText("5:30 PM");
    await views(page).getByRole("link", { name: /Hosting/ }).click();
    await expect(page).toHaveURL(/\/my-games\?view=hosting$/);
    await expect(row(page, title)).toBeVisible();
    await expectTitles(page, [title]);

    // A second student: empty schedule, joins on the details page, finds it under My Games.
    const player = await createConfirmedUser("mg-player", "Pat Player");
    const p = await newSession(browser, player, "/my-games");
    await expect(main(p).getByRole("heading", { name: "Your schedule is wide open" })).toBeVisible();
    await p.goto(`/games/${gameId}`);
    await main(p).getByRole("button", { name: /Join this game/ }).click();
    await expect(main(p).getByRole("status").filter({ hasText: "You're in" })).toBeVisible();
    await openMyGames(p);
    await expect(row(p, title).getByText("Joined", { exact: true })).toBeVisible();
    await expect(row(p, title)).toContainText("2 of 4 players · 2 spots left · Hosted by Maya Organizer");
    expect(await committedSchedule(player.id)).toEqual([gameId]);

    // Reload persistence, then details and discovery agree with the row.
    await p.reload();
    await expectRowCounts(p, title, 2, 4);
    await row(p, title).getByRole("link", { name: /Open game/ }).click();
    await expect(main(p).getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(main(p).getByRole("region", { name: "Availability" }).getByText("2 / 4 players")).toBeVisible();
    await p.goto(`/games?q=${encodeURIComponent(title)}`);
    await expect(p.getByRole("list", { name: "Upcoming games" }).getByRole("listitem").filter({ hasText: title }).getByText("2 of 4 players")).toBeVisible();

    // The organizer sees the new player on their own My Games.
    await page.reload();
    await expectRowCounts(page, title, 2, 4);

    // Leave, then My Games by the sidebar link: gone at once for the player, freed spot for the host.
    await p.goto(`/games/${gameId}`);
    await main(p).getByRole("button", { name: "Leave game" }).click();
    await p.getByRole("dialog", { name: "Leave this game?" }).getByRole("button", { name: "Leave game" }).click();
    await expect(main(p).getByRole("status").filter({ hasText: "You left this game" })).toBeVisible();
    await openMyGames(p);
    await expect(main(p).getByRole("heading", { name: "Your schedule is wide open" })).toBeVisible();
    await expect(myList(p)).toHaveCount(0);
    expect(await committedSchedule(player.id)).toEqual([]);
    await page.reload();
    await expectRowCounts(page, title, 1, 4);
    await p.context().close();
  });

  test("an edited start time reorders My Games; started and removed games drop out", async ({ page }) => {
    const organizer = await createConfirmedUser("mg-edit", "Edit Host");
    const other = await createConfirmedUser("mg-edit-other", "Other Host");
    const first = await createGame(organizer, "first", { day: 2 });
    const second = await createGame(organizer, "second", { day: 4 });
    const joined = await createGame(other, "joined", { day: 3 });
    const willStart = await createGame(other, "will start", { day: 5 });
    const willGo = await createGame(other, "will be removed", { day: 6 });
    for (const g of [joined, willStart, willGo]) await rpcJoin(organizer, g.id);

    await signIn(page, organizer, "/my-games");
    await expectTitles(page, [first.title, joined.title, second.title, willStart.title, willGo.title]);
    await expect(row(page, joined.title).getByText("Joined", { exact: true })).toBeVisible();
    await expect(row(page, joined.title)).toContainText("Hosted by Other Host");

    // Move the first game to after the others through the edit form.
    await page.goto(`/games/${first.id}/edit`);
    const form = page.getByRole("form", { name: "Edit game" });
    await form.getByLabel(/^Date/).fill(campusDate(8));
    await form.getByLabel(/^Start time/).fill("08:15");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
    await openMyGames(page);
    await expectTitles(page, [joined.title, second.title, willStart.title, willGo.title, first.title]);
    await expect(row(page, first.title)).toContainText("8:15 AM");

    await sql("update public.games set starts_at = now() - interval '1 minute' where id = $1", [willStart.id]);
    await sql("update public.games set status = 'removed', removed_at = now(), removed_by = $2 where id = $1", [willGo.id, other.id]);
    await page.reload();
    await expectTitles(page, [joined.title, second.title, first.title]);
    expect(await committedSchedule(organizer.id)).toEqual([joined.id, second.id, first.id]);
    await expect(main(page).getByText("3 upcoming games")).toBeVisible();
    await expect(views(page).getByRole("link", { name: "Hosting 2 games" })).toBeVisible();
  });

  test("switching accounts in the same browser never shows the previous student's schedule", async ({ page }) => {
    const a = await createConfirmedUser("mg-switch-a", "Switch A");
    const b = await createConfirmedUser("mg-switch-b", "Switch B");
    const ga = await createGame(a, "only for A");
    const gb = await createGame(b, "only for B");

    await signIn(page, a, "/my-games");
    await expect(row(page, ga.title)).toBeVisible();
    await page.locator("aside").getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    // Not even hidden: Cache Components keep visited pages mounted, so the tab must reload on sign-out.
    await expect.poll(() => page.content()).not.toContain(ga.title);
    await page.goto("/my-games");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-games$/);

    // Straight to My Games, so the only page in this document is B's schedule. (A's game is public, so
    // a Discover page B visited could legitimately list it, hidden or not; that isn't A's schedule.)
    await signIn(page, b, "/my-games");
    await expect(row(page, gb.title)).toBeVisible();
    await expectTitles(page, [gb.title]);
    expect(await page.content()).not.toContain(ga.title);
    // Through the app's own links too, and after Back/Forward.
    await sidebarLink(page, "Discover").click();
    await expect(page).toHaveURL(/\/games$/);
    await openMyGames(page);
    await expectTitles(page, [gb.title]);
    await page.goBack();
    await page.goForward();
    await expect(page).toHaveURL(/\/my-games$/);
    await expectTitles(page, [gb.title]);
  });
});

test.describe("My Games accessibility and layout", () => {
  test("view links work by keyboard, the page passes axe, and an unknown view is explained", async ({ page }) => {
    const user = await createConfirmedUser("mg-a11y", "Keyboard Host");
    const other = await createConfirmedUser("mg-a11y-other", "Other");
    await createGame(user, "hosted");
    await rpcJoin(user, (await createGame(other, "joined")).id);
    await signIn(page, user, "/my-games");
    await expect(myList(page).getByRole("listitem")).toHaveCount(2);
    expect(await axe(page)).toEqual([]);
    // Contracts: private responses are never shared-cacheable.
    const response = await page.request.get("/my-games");
    expect(response.headers()["cache-control"]).toMatch(/private|no-store/);

    const hostingLink = views(page).getByRole("link", { name: "Hosting 1 game" });
    await hostingLink.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/view=hosting$/);
    await expect(views(page).getByRole("link", { name: "Hosting 1 game" })).toHaveAttribute("aria-current", "page");
    await expect(myList(page).getByRole("listitem")).toHaveCount(1);
    expect(await axe(page)).toEqual([]);

    await page.goto("/my-games?view=everyone");
    await expect(main(page).getByText("Showing Upcoming")).toBeVisible();
    await expect(myList(page).getByRole("listitem")).toHaveCount(2);
  });

  for (const width of [375, 768, 1024, 1440]) {
    test(`no horizontal overflow at ${width}px with long titles`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const user = await createConfirmedUser(`mg-w${width}`, "Layout Host With A Fairly Long Display Name");
      await createGame(user, "A deliberately long game title to check wrapping on narrow phone screens", { maxPlayers: 30 });
      await signIn(page, user, "/my-games");
      await expect(myList(page).getByRole("listitem")).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const open = myList(page).getByRole("link", { name: /Open game/ });
      await expect(open).toBeInViewport();
      const box = await open.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    });
  }
});
