import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createConfirmedUser, runId, sql, studentClient } from "./support/local-stack";

/**
 * Stage 6 discovery and details (FR-03, FR-04, FR-07; phase 07) through the production build against
 * the local Supabase stack. Fixtures are created through the real create_game/join_game RPCs with the
 * students' own sessions. Every title carries a token unique to this run, and every search uses it,
 * so games from other suites or the dev seed can't change the results.
 */

// Search matches substrings, so neither token may contain the other.
const T = `e2e${runId()}a`.toLowerCase();
const T_PAGE = `e2e${runId()}b`.toLowerCase();
const LONG = `${T} Sunday-morning-extra-long-pickup-title-that-must-wrap-on-small-phones Supercalifragilistic`;

type User = Awaited<ReturnType<typeof createConfirmedUser>>;
let organizer: User;
let student: User;
const ids: Record<string, string> = {};

const serious = (violations: { impact?: string | null; id: string; nodes: { target: unknown[] }[] }[]) =>
  violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
const axe = async (page: Page) => serious((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations);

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

const results = (page: Page) => page.getByRole("list", { name: "Upcoming games" });
const cardTitles = async (page: Page) => (await results(page).getByRole("heading", { level: 3 }).allTextContents()).map((t) => t.replace(`${T} `, ""));
const filtersButton = (page: Page) => page.getByRole("button", { name: /^Filters/ });
const main = (page: Page) => page.getByRole("main");
/** Visible text only: with Cache Components the previous page stays in the DOM, hidden (Activity). */
const visibleText = (page: Page, text: string | RegExp) => main(page).getByText(text).filter({ visible: true });

async function openFilters(page: Page) {
  const button = filtersButton(page);
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.setTimeout(120_000);
  organizer = await createConfirmedUser("disc-org", "E2E Disc Organizer");
  student = await createConfirmedUser("disc-student", "E2E Disc Student");
  const org = await studentClient(organizer);
  const joiner = await studentClient(student);

  const create = async (key: string, title: string, sport: string, location: string, skill: string, atmosphere: string, day: number, time: string, max: number) => {
    const { data, error } = await org.rpc("create_game", {
      p_input: {
        title,
        sport,
        description: "Browser test fixture. Not a real game.",
        local_date: campusDate(day),
        local_time: time,
        timezone: "America/Los_Angeles",
        location,
        skill_level: skill,
        atmosphere,
        max_players: max,
      },
      p_request_id: randomUUID(),
    });
    if (error) throw new Error(`create_game ${key}: ${error.message}`);
    ids[key] = (data as { id: string }).id;
  };

  await create("tennis", `${T} Sunset Doubles`, "tennis", "tennis_courts", "beginner", "casual", 2, "16:00", 2);
  await create("hoops", `${T} Hoops Night`, "basketball", "bric", "all_levels", "competitive", 2, "18:00", 10);
  await create("badminton", `${T} Shuttle Doubles`, "badminton", "bronco_commons", "intermediate", "casual", 3, "13:00", 4);
  await create("long", LONG, "soccer", "auxiliary_athletics_field", "advanced", "competitive", 4, "09:00", 30);
  await create("started", `${T} Already Started`, "tennis", "tennis_courts", "beginner", "casual", 2, "10:00", 4);
  await create("removed", `${T} Removed Game`, "tennis", "tennis_courts", "beginner", "casual", 2, "11:00", 4);
  const joined = await joiner.rpc("join_game", { p_game_id: ids.tennis });
  if (joined.error) throw new Error(joined.error.message);
  await sql("update public.games set starts_at = now() - interval '1 hour' where id = $1", [ids.started]);
  await sql("update public.games set status = 'removed', removed_at = now(), removed_by = organizer_id where id = $1", [ids.removed]);

  for (let i = 0; i < 23; i++) {
    await create(`page${i}`, `${T_PAGE} Page Game ${String(i).padStart(2, "0")}`, "volleyball", "bric", "all_levels", "casual", 5, `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`, 6);
  }
});

test.describe("discovery (FR-03, FR-04)", () => {
  test("visitors browse upcoming games with counts only; started and removed games aren't listed", async ({ page }) => {
    await page.goto(`/games?q=${T}`);
    await expect(main(page).getByText("4 games match")).toBeVisible();
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles", "Hoops Night", "Shuttle Doubles", LONG.replace(`${T} `, "")]);
    const tennis = results(page).getByRole("listitem").filter({ hasText: "Sunset Doubles" });
    await expect(tennis.getByText("Full", { exact: true })).toBeVisible();
    await expect(tennis.getByText("2 of 2 players")).toBeVisible();
    await expect(tennis.getByText("No spots left")).toBeVisible();
    await expect(results(page).getByText("Sign in to see who's playing").first()).toBeVisible();
    await expect(main(page)).not.toContainText("E2E Disc Organizer");
    await expect(main(page)).not.toContainText("@cpp.edu");
    expect(await axe(page)).toEqual([]);
  });

  test("filters live in the URL, combine, and step back and forward with the browser", async ({ page }) => {
    await page.goto(`/games?q=${T}`);
    await openFilters(page);
    await page.getByLabel("Sport", { exact: true }).selectOption({ label: "Tennis" });
    await expect(page).toHaveURL(new RegExp(`/games\\?q=${T}&sport=tennis$`));
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles"]);

    await page.getByLabel("Availability").selectOption({ label: "Open spots only" });
    await expect(page).toHaveURL(/sport=tennis&availability=open$/);
    await expect(main(page).getByRole("heading", { name: "No games match those filters" })).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/games");
    expect(await axe(page)).toEqual([]);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`sport=tennis$`));
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles"]);
    await expect(page.getByLabel("Availability")).toHaveValue("all");
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/games\\?q=${T}$`));
    await expect.poll(async () => (await cardTitles(page)).length).toBe(4);
    await expect(page.getByLabel("Sport", { exact: true })).toHaveValue("");
    await page.goForward();
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles"]);
    await expect(page.getByLabel("Sport", { exact: true })).toHaveValue("tennis");

    await page.getByRole("link", { name: "Clear all" }).click();
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.getByRole("searchbox", { name: "Search games" })).toHaveValue("");
  });

  test("a shared link restores filters, including the All levels rule, date and location", async ({ page }) => {
    await page.goto(`/games?q=${T}&skill=beginner`);
    await expect(page.getByLabel("Skill level")).toHaveValue("beginner");
    await expect(filtersButton(page)).toHaveAttribute("aria-expanded", "true");
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles", "Hoops Night"]); // beginner + all levels

    await page.goto(`/games?q=${T}&date=${campusDate(3)}&location=bronco_commons&atmosphere=casual`);
    await expect.poll(() => cardTitles(page)).toEqual(["Shuttle Doubles"]);
    await expect(page.getByLabel("Date")).toHaveValue(campusDate(3));

    await page.goto(`/games?q=${T}%20doubles`);
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles", "Shuttle Doubles"]);
  });

  test("unrecognized filter values are refused and named, not guessed", async ({ page }) => {
    await page.goto(`/games?q=${T}&sport=curling&skill=pro`);
    await expect(main(page).getByText("Some filters in this link weren't recognized")).toBeVisible();
    await expect(main(page).getByText("Not applied: Sport, Skill level.")).toBeVisible();
    await expect.poll(async () => (await cardTitles(page)).length).toBe(4);
  });

  test("pages through results with Later/Earlier links; Back returns to the previous page", async ({ page }) => {
    await page.goto(`/games?q=${T_PAGE}`);
    await expect(main(page).getByText("23 games match")).toBeVisible();
    await expect(results(page).getByRole("listitem")).toHaveCount(20);
    await expect(main(page).getByRole("link", { name: "Earlier games" })).toHaveCount(0);

    await main(page).getByRole("link", { name: "Later games" }).click();
    await expect(page).toHaveURL(/cursor=v1\.n\./);
    await expect(results(page).getByRole("listitem")).toHaveCount(3);
    await expect.poll(() => cardTitles(page)).toEqual([`${T_PAGE} Page Game 20`, `${T_PAGE} Page Game 21`, `${T_PAGE} Page Game 22`].map((t) => t.replace(`${T} `, "")));
    await expect(main(page).getByRole("link", { name: "Later games" })).toHaveCount(0);

    await main(page).getByRole("link", { name: "Earlier games" }).click();
    await expect(results(page).getByRole("listitem")).toHaveCount(20);
    await expect.poll(async () => (await cardTitles(page))[0]).toBe(`${T_PAGE} Page Game 00`);
    await page.goBack();
    await expect(results(page).getByRole("listitem")).toHaveCount(3);
  });

  test("works with the keyboard alone; focus stays on a filter after it applies", async ({ page }) => {
    await page.goto("/games");
    const search = page.getByRole("searchbox", { name: "Search games" });
    await search.focus();
    await page.keyboard.type(T);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`q=${T}$`));
    await expect.poll(async () => (await cardTitles(page)).length).toBe(4);

    await page.keyboard.press("Tab"); // Search button
    await page.keyboard.press("Tab"); // Filters
    await expect(filtersButton(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(filtersButton(page)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    const sport = page.getByLabel("Sport", { exact: true });
    await expect(sport).toBeFocused();
    await page.keyboard.type("Badminton");
    await expect(page).toHaveURL(/sport=badminton/);
    await expect.poll(() => cardTitles(page)).toEqual(["Shuttle Doubles"]);
    await expect(sport).toBeFocused();
  });
});

test.describe("details (FR-07)", () => {
  test("a card opens the full details; Back to games keeps the filters; counts agree", async ({ page }) => {
    await signIn(page, student, `/games?q=${T}&sport=tennis`);
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles"]);
    const card = results(page).getByRole("listitem").first();
    await expect(card.getByText("Hosted by E2E Disc Organizer")).toBeVisible();
    await expect(card.getByText("2 of 2 players")).toBeVisible();
    await card.getByRole("link", { name: /View game/ }).click();

    await expect(page).toHaveURL(new RegExp(`/games/${ids.tennis}$`));
    const m = main(page);
    await expect(m.getByRole("heading", { level: 1, name: `${T} Sunset Doubles` })).toBeVisible();
    for (const [label, value] of [
      ["Sport", "Tennis"],
      ["Campus location", "Tennis Courts"],
      ["Skill level", "Beginner"],
      ["Atmosphere", "Casual"],
      ["Status", "Full"],
    ]) {
      await expect(m.locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) }).locator("dd")).toHaveText(value);
    }
    await expect(visibleText(page, "Browser test fixture. Not a real game.")).toBeVisible();
    await expect(visibleText(page, "2 / 2 players")).toBeVisible();
    await expect(visibleText(page, "No spots left")).toBeVisible();
    const players = m.getByRole("list", { name: "Players" });
    await expect(players.getByRole("listitem")).toHaveCount(2);
    await expect(players).toContainText("E2E Disc Organizer · Organizer");
    await expect(players).toContainText("E2E Disc Student");
    await expect(m).not.toContainText("@cpp.edu");
    expect(await axe(page)).toEqual([]);

    await m.getByRole("link", { name: "Back to games" }).click();
    await expect(page).toHaveURL(new RegExp(`/games\\?q=${T}&sport=tennis$`));
    await expect.poll(() => cardTitles(page)).toEqual(["Sunset Doubles"]);
  });

  test("visitors get details with counts but no names (A03)", async ({ page }) => {
    await page.goto(`/games/${ids.badminton}`);
    const m = main(page);
    await expect(m.getByRole("heading", { level: 1, name: `${T} Shuttle Doubles` })).toBeVisible();
    await expect(visibleText(page, "1 / 4 players")).toBeVisible();
    await expect(visibleText(page, "3 spots left")).toBeVisible();
    await expect(visibleText(page, "Sign in to see who's hosting.")).toBeVisible();
    await expect(m.getByRole("list", { name: "Players" })).toHaveCount(0);
    await expect(m).not.toContainText("E2E Disc Organizer");
    expect(await axe(page)).toEqual([]);
  });

  test("a started game stays readable by direct link; a removed one is unavailable", async ({ page }) => {
    await page.goto(`/games/${ids.started}`);
    await expect(visibleText(page, "This game has started. It can no longer be edited, joined or left.")).toBeVisible();
    await expect(main(page).getByRole("definition").filter({ hasText: /^Started$/ })).toBeVisible();
    await page.goto(`/games/${ids.removed}`);
    await expect(main(page).getByRole("heading", { name: "This game isn't available" })).toBeVisible();
  });
});

test.describe("layout (NFR-01)", () => {
  for (const width of [375, 768, 1024, 1440]) {
    test(`discovery with open filters and details have no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.goto(`/games?q=${T}&availability=open`);
      await expect(results(page).getByRole("listitem")).toHaveCount(3);
      await expect(filtersButton(page)).toHaveAttribute("aria-expanded", "true");
      expect(await overflow()).toBeLessThanOrEqual(0);
      await page.goto(`/games/${ids.long}`);
      await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
});
