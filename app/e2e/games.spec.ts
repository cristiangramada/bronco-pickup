import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { createConfirmedUser, sql } from "./support/local-stack";

/**
 * Stage 5 game creation and editing (FR-05, FR-06; phases 04 and 06) through the production build,
 * against the real local Supabase Auth and database. Every save is checked again after a reload or
 * in a new session, and in the committed rows, so nothing here can pass on client state alone.
 */

type User = Awaited<ReturnType<typeof createConfirmedUser>>;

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

/** Campus date (YYYY-MM-DD) `days` from now. */
function campusDate(days: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + days * 86_400_000),
  );
}

/** Next fall-back Sunday (first Sunday of November) at least two days away. */
function nextFallBack(): string {
  const now = new Date();
  for (let year = now.getUTCFullYear(); ; year++) {
    const first = new Date(Date.UTC(year, 10, 1));
    const day = 1 + ((7 - first.getUTCDay()) % 7);
    if (Date.UTC(year, 10, day) > now.getTime() + 2 * 86_400_000) return `${year}-11-${String(day).padStart(2, "0")}`;
  }
}

const createForm = (page: Page) => page.getByRole("form", { name: "Create a game" });
const editForm = (page: Page) => page.getByRole("form", { name: "Edit game" });

async function fillGame(form: Locator, v: { title: string; sport: string; location: string; description: string; date: string; time: string; max: string }) {
  await form.getByLabel(/^Game title/).fill(v.title);
  await form.getByLabel(/^Sport/).selectOption({ label: v.sport });
  await form.getByLabel(/^Maximum players/).fill(v.max);
  await form.getByLabel(/^Description/).fill(v.description);
  await form.getByLabel(/^Date/).fill(v.date);
  await form.getByLabel(/^Start time/).fill(v.time);
  await form.getByLabel(/^CPP location/).selectOption({ label: v.location });
}

async function gamesOf(userId: string) {
  return sql<{ id: string; title: string; sport_id: string; description: string; location_id: string; skill_level: string; atmosphere: string; max_players: number; starts_at: Date; organizer_id: string; members: number; organizer_members: number; updated: boolean }>(
    `select g.id, g.title, g.sport_id, g.description, g.location_id, g.skill_level, g.atmosphere, g.max_players, g.starts_at, g.organizer_id,
            (select count(*)::int from public.participations p where p.game_id = g.id) as members,
            (select count(*)::int from public.participations p where p.game_id = g.id and p.user_id = g.organizer_id) as organizer_members,
            g.updated_at > g.created_at as updated
       from public.games g where g.organizer_id = $1 order by g.created_at`,
    [userId],
  );
}

function gameIdFrom(page: Page): string {
  const id = /\/games\/([0-9a-f-]{36})/.exec(page.url())?.[1];
  if (!id) throw new Error(`not on a game page: ${page.url()}`);
  return id;
}

/** A game created directly through the app's create flow (used as a fixture by later tests). */
async function createThroughUi(page: Page, title: string, overrides: Partial<Parameters<typeof fillGame>[1]> = {}): Promise<string> {
  await page.goto("/games/new");
  await fillGame(createForm(page), {
    title,
    sport: "Basketball",
    location: "BRIC",
    description: "E2E fixture. Not a real game.",
    date: campusDate(3),
    time: "18:00",
    max: "6",
    ...overrides,
  });
  await createForm(page).getByRole("button", { name: "Publish game" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible({ timeout: 15_000 });
  return gameIdFrom(page);
}

// Note: with Cache Components, Next keeps the previous page mounted but hidden after a client
// navigation, so assertions about "no form" use role queries, which skip hidden content.
const serious = (violations: { impact?: string | null }[]) => violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test.describe("create a game (FR-05)", () => {
  test("publishes every field, confirms only after saving, and the game survives a refresh and a new session", async ({ page, browser }) => {
    const organizer = await createConfirmedUser("gm-create", "Jordan Organizer");
    await signIn(page, organizer, "/games/new");
    await expect(page.getByRole("heading", { name: "Create a game", level: 1 })).toBeVisible();
    await expect(page.getByText("A meeting point, not a reservation")).toBeVisible();

    const form = createForm(page);
    const date = campusDate(5);
    await fillGame(form, {
      title: "Sunset Doubles Tennis",
      sport: "Tennis",
      location: "Tennis Courts",
      description: "Relaxed doubles after class.\nBring a racquet if you have one.",
      date,
      time: "16:30",
      max: "4",
    });
    // A07: only locations that offer the sport are offered.
    await expect(form.getByLabel(/^CPP location/).locator("option")).toHaveText(["Choose a location", "Tennis Courts"]);
    await form.getByRole("radio", { name: /Advanced/ }).check();
    await form.getByRole("radio", { name: /Competitive/ }).check();
    await expect(form.getByText(/^Starts .* at 4:30\sP[MS]/)).toBeVisible();
    await form.getByRole("button", { name: "Publish game" }).click();

    await expect(page).toHaveURL(/\/games\/[0-9a-f-]{36}\?published=1$/);
    await expect(page.getByRole("status").filter({ hasText: "Game published" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sunset Doubles Tennis", level: 1 })).toBeVisible();
    const id = gameIdFrom(page);

    const rows = await gamesOf(organizer.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id,
      title: "Sunset Doubles Tennis",
      sport_id: "tennis",
      description: "Relaxed doubles after class.\nBring a racquet if you have one.",
      location_id: "tennis_courts",
      skill_level: "advanced",
      atmosphere: "competitive",
      max_players: 4,
      organizer_id: organizer.id,
      members: 1,
      organizer_members: 1,
      updated: false,
    });
    const campus = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", dateStyle: "short", timeStyle: "short", hourCycle: "h23" });
    expect(campus.format(rows[0].starts_at)).toBe(`${date}, 16:30`);

    // Stable URL: persisted values after a refresh (confirmation only on the first view).
    await page.goto(`/games/${id}`);
    await expect(page.getByRole("heading", { name: "Sunset Doubles Tennis", level: 1 })).toBeVisible();
    await expect(page.getByText("Game published")).toHaveCount(0);
    for (const text of ["Tennis Courts", "Advanced · Competitive", "1 / 4 players", "3 spots left", "Relaxed doubles after class."]) {
      await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByRole("list", { name: "Players" }).getByText("Jordan Organizer · Organizer")).toBeVisible();
    await expect(page.getByText(/^Updated /)).toHaveCount(0);

    // A new session of another student sees the same committed game, but no edit control.
    const other = await newSession(browser, await createConfirmedUser("gm-viewer"), `/games/${id}`);
    await expect(other.getByRole("heading", { name: "Sunset Doubles Tennis", level: 1 })).toBeVisible();
    await expect(other.getByText("Jordan Organizer").first()).toBeVisible();
    await expect(other.getByRole("link", { name: "Edit game" })).toHaveCount(0);

    // Visitors: details and counts, no names (A03).
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/games/${id}`);
    await expect(visitor.getByRole("heading", { name: "Sunset Doubles Tennis", level: 1 })).toBeVisible();
    await expect(visitor.getByText("1 / 4 players")).toBeVisible();
    await expect(visitor.getByText("Jordan Organizer")).toHaveCount(0);
    await expect(visitor.getByText(/to see who.s playing/)).toBeVisible();
  });

  test("invalid input is explained, kept, and nothing is saved", async ({ page }) => {
    const user = await createConfirmedUser("gm-invalid");
    await signIn(page, user, "/games/new");
    const form = createForm(page);
    await form.getByLabel(/^Game title/).fill("   ");
    await form.getByLabel(/^Maximum players/).fill("31");
    await form.getByLabel(/^Description/).fill("Keep this text");
    await form.getByLabel(/^Date/).fill(campusDate(-1));
    await form.getByRole("button", { name: "Publish game" }).click();

    const summary = page.getByRole("alert").filter({ hasText: "Some game details need attention." });
    await expect(summary).toBeVisible();
    await expect(page.locator(":focus")).toContainText("Some game details need attention.");
    for (const message of ["Enter a title.", "Choose a sport from the list.", "Choose a location from the list.", "Enter a whole number from 2 to 30.", "Choose today or a later date."]) {
      await expect(form.getByText(message)).toBeVisible();
    }
    await expect(form.getByLabel(/^Description/)).toHaveValue("Keep this text");
    await expect(page).toHaveURL(/\/games\/new$/);
    expect(await gamesOf(user.id)).toHaveLength(0);

    const results = await new AxeBuilder({ page }).analyze();
    expect(serious(results.violations)).toEqual([]);
  });

  test("a duplicated request and a lost response still publish exactly one game", async ({ page }) => {
    const user = await createConfirmedUser("gm-dupe");
    await signIn(page, user, "/games/new");

    // 1) The browser's request reaches the server twice (identical body, same request id).
    await page.route("**/games/new", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fetch();
      await route.fulfill({ response: await route.fetch() });
    });
    await fillGame(createForm(page), { title: "Sent twice", sport: "Soccer", location: "Auxiliary Athletics Field", description: "Duplicate test.", date: campusDate(2), time: "10:00", max: "10" });
    await createForm(page).getByRole("button", { name: "Publish game" }).click();
    await expect(page.getByRole("heading", { name: "Sent twice", level: 1 })).toBeVisible({ timeout: 15_000 });
    await page.unrouteAll({ behavior: "wait" });
    expect((await gamesOf(user.id)).map((g) => [g.title, g.members])).toEqual([["Sent twice", 1]]);

    // 2) The game is saved but the response never arrives; publishing again doesn't duplicate it.
    await page.goto("/games/new");
    let dropped = false;
    await page.route("**/games/new", async (route) => {
      if (route.request().method() !== "POST" || dropped) return route.continue();
      dropped = true;
      await route.fetch();
      await route.abort("failed");
    });
    await fillGame(createForm(page), { title: "Lost response", sport: "Frisbee", location: "Bronco Commons", description: "Retry test.", date: campusDate(2), time: "11:00", max: "12" });
    await createForm(page).getByRole("button", { name: "Publish game" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /won't be published twice/ })).toBeVisible();
    await expect(createForm(page).getByLabel(/^Game title/)).toHaveValue("Lost response");
    await createForm(page).getByRole("button", { name: "Publish game" }).click();
    await expect(page.getByRole("heading", { name: "Lost response", level: 1 })).toBeVisible({ timeout: 15_000 });
    expect((await gamesOf(user.id)).map((g) => [g.title, g.members])).toEqual([
      ["Sent twice", 1],
      ["Lost response", 1],
    ]);
  });

  test("the repeated fall-back hour needs an explicit choice (D04)", async ({ page }) => {
    const user = await createConfirmedUser("gm-dst");
    await signIn(page, user, "/games/new");
    const form = createForm(page);
    const date = nextFallBack();
    await fillGame(form, { title: "Night swim", sport: "Swimming", location: "BRIC", description: "DST test.", date, time: "01:30", max: "5" });
    const group = form.getByRole("group", { name: /Which 1:30/ });
    await expect(group).toBeVisible();
    await form.getByRole("button", { name: "Publish game" }).click();
    await expect(form.getByText(/Choose which one you mean/)).toBeVisible();
    await group.getByRole("radio", { name: /PST/ }).check();
    await form.getByRole("button", { name: "Publish game" }).click();
    await expect(page.getByRole("heading", { name: "Night swim", level: 1 })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("main").locator("time").filter({ hasText: /1:30\sAM PST/ })).toBeVisible();
    const [row] = await gamesOf(user.id);
    expect(row.starts_at.toISOString()).toBe(`${date}T09:30:00.000Z`);
  });

  test("works with the keyboard alone and passes axe", async ({ page }) => {
    const user = await createConfirmedUser("gm-keys");
    await signIn(page, user, "/games/new");
    await expect(page).toHaveTitle(/Create a game/);
    expect(serious((await new AxeBuilder({ page }).analyze()).violations)).toEqual([]);

    const form = createForm(page);
    async function tabTo(target: Locator) {
      for (let i = 0; i < 40; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) return;
        await page.keyboard.press("Tab");
      }
      throw new Error("could not reach the control with Tab");
    }
    await page.getByRole("main").focus();
    await tabTo(form.getByLabel(/^Game title/));
    await page.keyboard.type("Keyboard hoops");
    await tabTo(form.getByLabel(/^Sport/));
    await page.keyboard.type("Basketball");
    await tabTo(form.getByLabel(/^Description/));
    await page.keyboard.type("Made without a mouse.");
    await tabTo(form.getByLabel(/^CPP location/));
    await page.keyboard.type("BRIC");
    await tabTo(form.getByRole("radio", { name: /Intermediate/ }));
    await page.keyboard.press("ArrowRight");
    await expect(form.getByRole("radio", { name: /Advanced/ })).toBeChecked();
    await tabTo(form.getByRole("button", { name: "Publish game" }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Keyboard hoops", level: 1 })).toBeVisible({ timeout: 15_000 });
    expect((await gamesOf(user.id)).map((g) => [g.sport_id, g.location_id, g.skill_level])).toEqual([["basketball", "bric", "advanced"]]);
    expect(serious((await new AxeBuilder({ page }).analyze()).violations)).toEqual([]);
  });
});

test.describe("edit a game (FR-06)", () => {
  test("the organizer edits every field; others see the change and the Updated note", async ({ page, browser }) => {
    const organizer = await createConfirmedUser("gm-edit", "Edit Organizer");
    await signIn(page, organizer, "/games/new");
    const id = await createThroughUi(page, "Before the edit");

    await page.getByRole("link", { name: "Edit game" }).click();
    await expect(page.getByRole("heading", { name: "Edit game", level: 1 })).toBeVisible();
    const form = editForm(page);
    await expect(form.getByLabel(/^Game title/)).toHaveValue("Before the edit");
    await expect(form.getByLabel(/^Date/)).toHaveValue(campusDate(3));
    await expect(form.getByLabel(/^Start time/)).toHaveValue("18:00");
    expect(serious((await new AxeBuilder({ page }).analyze()).violations)).toEqual([]);

    const date = campusDate(7);
    await fillGame(form, { title: "After the edit", sport: "Flag Football", location: "Auxiliary Athletics Field", description: "New plan: flag football.", date, time: "09:45", max: "14" });
    await form.getByRole("radio", { name: /All levels/ }).check();
    await form.getByRole("radio", { name: /Competitive/ }).check();
    await form.getByRole("button", { name: "Save changes" }).click();

    await expect(page).toHaveURL(new RegExp(`/games/${id}\\?saved=1$`));
    await expect(page.getByRole("status").filter({ hasText: "Changes saved" })).toBeVisible();
    await expect(page.getByText(/^Updated /)).toBeVisible();
    const [row] = await gamesOf(organizer.id);
    expect(row).toMatchObject({ id, title: "After the edit", sport_id: "flag_football", location_id: "auxiliary_athletics_field", skill_level: "all_levels", atmosphere: "competitive", max_players: 14, updated: true, members: 1 });

    const other = await newSession(browser, await createConfirmedUser("gm-edit-view"), `/games/${id}`);
    await expect(other.getByRole("heading", { name: "After the edit", level: 1 })).toBeVisible();
    await expect(other.getByText(/^Updated /)).toBeVisible();
    await expect(other.getByText("1 / 14 players")).toBeVisible();
  });

  test("other students get no form, and visitors are sent to sign in", async ({ page, browser }) => {
    const organizer = await createConfirmedUser("gm-owner");
    await signIn(page, organizer, "/games/new");
    const id = await createThroughUi(page, "Not yours to edit");

    const other = await newSession(browser, await createConfirmedUser("gm-intruder"), `/games/${id}/edit`);
    await expect(other.getByRole("heading", { name: "Edit game", level: 1 })).toBeVisible();
    await expect(other.getByText("Only the organizer can edit this game")).toBeVisible();
    await expect(other.getByRole("main").locator("form")).toHaveCount(0);

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/games/${id}/edit`);
    await expect(visitor).toHaveURL(`/sign-in?next=${encodeURIComponent(`/games/${id}/edit`)}`);
    expect((await gamesOf(organizer.id))[0]).toMatchObject({ title: "Not yours to edit", updated: false });
  });

  test("a stale tab can't silently overwrite a newer save", async ({ page }) => {
    const organizer = await createConfirmedUser("gm-stale");
    await signIn(page, organizer, "/games/new");
    const id = await createThroughUi(page, "Original title");

    const tabA = page;
    const tabB = await page.context().newPage();
    await tabA.goto(`/games/${id}/edit`);
    await tabB.goto(`/games/${id}/edit`);

    await editForm(tabA).getByLabel(/^Game title/).fill("Saved in tab A");
    await editForm(tabA).getByRole("button", { name: "Save changes" }).click();
    await expect(tabA).toHaveURL(/\?saved=1$/);

    await editForm(tabB).getByLabel(/^Maximum players/).fill("9");
    await editForm(tabB).getByRole("button", { name: "Save changes" }).click();
    const alert = tabB.getByRole("alert").filter({ hasText: "This game was changed after you opened this page" });
    await expect(alert).toBeVisible();
    await expect(alert.getByText("Title: Saved in tab A")).toBeVisible();
    await expect(editForm(tabB).getByLabel(/^Maximum players/)).toHaveValue("9");
    expect((await gamesOf(organizer.id))[0]).toMatchObject({ title: "Saved in tab A", max_players: 6 });

    // Choosing to load the latest keeps tab A's save; then tab B's capacity change is re-applied deliberately.
    await alert.getByRole("button", { name: "Load the latest details" }).click();
    await expect(editForm(tabB).getByLabel(/^Game title/)).toHaveValue("Saved in tab A");
    await editForm(tabB).getByLabel(/^Maximum players/).fill("9");
    await editForm(tabB).getByRole("button", { name: "Save changes" }).click();
    await expect(tabB).toHaveURL(/\?saved=1$/);
    expect((await gamesOf(organizer.id))[0]).toMatchObject({ title: "Saved in tab A", max_players: 9 });
  });

  test("capacity below attendance is refused by the server, and started games can't be edited", async ({ page }) => {
    const organizer = await createConfirmedUser("gm-cap");
    await signIn(page, organizer, "/games/new");
    const id = await createThroughUi(page, "Capacity check", { max: "5" });
    await page.goto(`/games/${id}/edit`);

    // Two players join after the form was opened (the form still thinks only the organizer is in).
    const [p1, p2] = await Promise.all([createConfirmedUser("gm-cap-1"), createConfirmedUser("gm-cap-2")]);
    await sql("insert into public.participations (game_id, user_id) values ($1, $2), ($1, $3)", [id, p1.id, p2.id]);

    await editForm(page).getByLabel(/^Maximum players/).fill("2");
    await editForm(page).getByRole("button", { name: "Save changes" }).click();
    await expect(editForm(page).getByText(/at least 3/)).toBeVisible();
    expect((await gamesOf(organizer.id))[0]).toMatchObject({ max_players: 5, members: 3, updated: false });

    await sql("update public.games set starts_at = now() - interval '1 minute' where id = $1", [id]);
    await page.goto(`/games/${id}/edit`);
    await expect(page.getByText("This game has already started")).toBeVisible();
    await expect(page.getByRole("main").locator("form")).toHaveCount(0);
    await page.goto(`/games/${id}`);
    await expect(page.getByText(/This game has started/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit game" })).toHaveCount(0);
  });
});

test.describe("layout", () => {
  for (const width of [375, 768, 1024, 1440]) {
    test(`create, details and edit have no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const user = await createConfirmedUser(`gm-w${width}`, "A Rather Long Organizer Display Name");
      await signIn(page, user, "/games/new");
      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await overflow()).toBeLessThanOrEqual(0);
      const id = await createThroughUi(page, "A long title that keeps going to test wrapping on narrow screens ok", {
        sport: "Rock Climbing",
        description: "Long words: Supercalifragilisticexpialidocious-climbing-session-at-the-wall.",
      });
      expect(await overflow()).toBeLessThanOrEqual(0);
      await page.goto(`/games/${id}/edit`);
      await expect(editForm(page)).toBeVisible();
      expect(await overflow()).toBeLessThanOrEqual(0);
    });
  }
});
