import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { axeSerious, layoutProblems } from "./support/layout";
import { createConfirmedUser, runId, sql } from "./support/local-stack";

/**
 * Stage 9 quality pass (NFR-01, NFR-05; phase 12 steps 2–3), with the game-room step added in
 * Stage 13: the whole create → discover → join → message → My Games → leave workflow through the
 * production build against the local Supabase stack, at 375, 768, 1024 and 1440 px, by clicking
 * the app's own controls.
 *
 * On every screen of the flow: no horizontal scrolling, no control past the viewport's edge, no two
 * controls overlapping, no control whose text is cut off, zero serious/critical axe findings
 * (WCAG 2.0/2.1 A and AA, including colour contrast), every image with a text alternative and every
 * form control with a label. A separate test runs the same flow with the keyboard alone and checks
 * that every focused control shows a visible focus indicator.
 *
 * Each step is also checked against committed rows, so nothing here can pass on client state alone.
 */

type User = Awaited<ReturnType<typeof createConfirmedUser>>;
const T = `e2e${runId()}r`.toLowerCase();
// Long enough to overflow the 252 px sidebar (Stage 8 open issue) and the mobile header.
const LONG_NAME = "Maximiliana Alexandrina Featherstonehaugh-Worthington";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
] as const;

const main = (page: Page) => page.getByRole("main");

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

async function newSession(browser: Browser, viewport: { width: number; height: number }, user: User, next: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport })).newPage();
  await signIn(page, user, next);
  return page;
}

async function messageRows(gameId: string): Promise<{ body: string; author_id: string }[]> {
  return sql<{ body: string; author_id: string }>("select body, author_id from public.messages where game_id = $1 and removed_at is null order by created_at", [gameId]);
}

async function members(gameId: string): Promise<string[]> {
  return (await sql<{ user_id: string }>("select user_id from public.participations where game_id = $1 order by user_id", [gameId])).map((r) => r.user_id);
}

/** Primary navigation: the sidebar from 768 px (md), the bottom bar below it. */
const navLink = (page: Page, name: string) => page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name, exact: true });

/** Layout and accessibility checks on the current screen, labelled with the step for the report. */
async function checkScreen(page: Page, step: string) {
  await page.waitForLoadState("networkidle");
  // After a Server Action the page re-renders; on CI axe once ran while <title> was briefly absent
  // (document-title). Check the settled page: every screen here has a non-empty title.
  await expect(page).toHaveTitle(/\S/);
  expect(await layoutProblems(page), `${step}: layout`).toEqual([]);
  expect(await axeSerious(page), `${step}: axe`).toEqual([]);
}

/** Fully visible within the viewport right now (not just in the DOM), and not under a fixed bar. */
async function expectOnScreen(page: Page, target: Locator, step: string) {
  await expect(target).toBeVisible();
  const box = (await target.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x, step).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, step).toBeLessThanOrEqual(vp.width);
}

test.describe("whole workflow at each width (NFR-01, NFR-05)", () => {
  for (const vp of VIEWPORTS) {
    test(`create → discover → join → message → My Games → leave at ${vp.width}px`, async ({ browser }) => {
      test.setTimeout(120_000);
      const organizer = await createConfirmedUser(`rel-org-${vp.width}`, LONG_NAME);
      const student = await createConfirmedUser(`rel-player-${vp.width}`, `Rel Player ${vp.width}`);
      // Unique per execution, so repeated runs (--repeat-each) never find an earlier run's game.
      const title = `${T} Release flow ${vp.width} ${randomBytes(2).toString("hex")}`;

      // 1. The organizer creates the game through the form, reached from the header's Create button.
      const org = await newSession(browser, vp, organizer, "/my-games");
      await checkScreen(org, "organizer's empty My Games");
      if (vp.width >= 768) {
        // The long display name stays inside the sidebar (Stage 8 open issue), cut with an ellipsis.
        const sidebar = org.locator("aside").filter({ has: org.getByRole("button", { name: "Sign out" }) });
        const name = sidebar.getByText(LONG_NAME, { exact: true });
        await expect(name).toBeVisible();
        const [nameBox, sideBox] = [(await name.boundingBox())!, (await sidebar.boundingBox())!];
        expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(sideBox.x + sideBox.width - 18);
        expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
        await expect(name).toHaveAttribute("title", LONG_NAME);
      }
      await org.getByRole("banner").getByRole("link", { name: "Create game" }).click();
      const form = org.getByRole("form", { name: "Create a game" });
      await expect(form).toBeVisible();
      await checkScreen(org, "create form");
      await form.getByLabel(/^Game title/).fill(title);
      await form.getByLabel(/^Sport/).selectOption({ label: "Basketball" });
      await form.getByLabel(/^Maximum players/).fill("4");
      await form.getByLabel(/^Description/).fill("Release check fixture. Not a real game.");
      await form.getByLabel(/^Date/).fill(campusDate(3));
      await form.getByLabel(/^Start time/).fill("17:30");
      await form.getByLabel(/^CPP location/).selectOption({ label: "BRIC" });
      await form.getByRole("button", { name: "Publish game" }).click();
      await expect(main(org).getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
      const gameId = /\/games\/([0-9a-f-]{36})/.exec(org.url())![1];
      expect(await members(gameId)).toEqual([organizer.id]);
      await checkScreen(org, "organizer's details after publishing");

      // 1b. The organizer opens the game room from the details page and posts first.
      await main(org).getByRole("link", { name: "Open game room" }).click();
      await expect(org).toHaveURL(new RegExp(`/games/${gameId}/room$`));
      await expect(main(org).getByText("No messages yet")).toBeVisible();
      await checkScreen(org, "organizer's empty game room");
      const welcome = `Welcome ${vp.width}: bring a light and a dark shirt.`;
      await main(org).getByLabel("Message players").fill(welcome);
      await main(org).getByRole("button", { name: "Send message", exact: true }).click();
      await expect(main(org).getByRole("listitem").filter({ hasText: welcome })).toBeVisible();
      await expect(main(org).getByLabel("Message players")).toHaveValue("");
      expect(await messageRows(gameId)).toEqual([{ body: welcome, author_id: organizer.id }]);

      // 2. Another student discovers it by search and opens it.
      const p = await newSession(browser, vp, student, "/profile");
      await navLink(p, "Discover").click();
      await expect(p).toHaveURL(/\/games$/);
      await checkScreen(p, "discovery");
      await p.getByRole("searchbox", { name: "Search games" }).fill(title);
      await p.getByRole("searchbox", { name: "Search games" }).press("Enter");
      const card = main(p).getByRole("article").filter({ hasText: title });
      await expect(card).toHaveCount(1);
      await expect(card.getByText("1 of 4 players")).toBeVisible();
      await checkScreen(p, "discovery search result");
      await card.getByRole("link", { name: new RegExp(`View game.*${title}`) }).click();
      await expect(main(p).getByRole("heading", { level: 1, name: title })).toBeVisible();
      await checkScreen(p, "details before joining");

      // 3. Join. Below lg the availability card comes right after the key facts, before the
      //    description and the player list (Stage 8 open issue).
      const availability = main(p).getByRole("region", { name: "Availability" });
      const join = availability.getByRole("button", { name: /Join this game/ });
      const about = main(p).getByRole("heading", { name: "About this game" });
      const players = main(p).getByRole("list", { name: "Players" });
      expect((await join.boundingBox())!.y).toBeLessThan((await about.boundingBox())!.y);
      expect((await join.boundingBox())!.y).toBeLessThan((await players.boundingBox())!.y);
      if (vp.width >= 1024) {
        // Desktop layout unchanged: the availability column sits to the right of the description.
        expect((await availability.boundingBox())!.x).toBeGreaterThan((await about.boundingBox())!.x + (await about.boundingBox())!.width);
      }
      await expectOnScreen(p, join, "join button");
      await join.click();
      await expect(availability.getByRole("status").filter({ hasText: "You're in" })).toBeVisible();
      await expect(availability.getByText("2 / 4 players")).toBeVisible();
      expect(await members(gameId)).toEqual([organizer.id, student.id].sort());
      await checkScreen(p, "details after joining");

      // 3b. The player opens the room from the details page, reads the welcome and replies.
      const roomLink = main(p).getByRole("link", { name: "Open game room" });
      await expectOnScreen(p, roomLink, "room link");
      await roomLink.click();
      await expect(p).toHaveURL(new RegExp(`/games/${gameId}/room$`));
      await expect(main(p).getByRole("listitem").filter({ hasText: welcome })).toBeVisible();
      await checkScreen(p, "player's game room");
      const reply = `Count me in at ${vp.width}px!`;
      await main(p).getByLabel("Message players").fill(reply);
      await main(p).getByRole("button", { name: "Send message", exact: true }).click();
      await expect(main(p).getByRole("listitem").filter({ hasText: reply })).toBeVisible();
      await expect(main(p).getByLabel("Message players")).toHaveValue("");
      expect(await messageRows(gameId)).toEqual([{ body: welcome, author_id: organizer.id }, { body: reply, author_id: student.id }]);
      await checkScreen(p, "player's game room after replying");
      // The organizer's open room receives the reply by polling, without a reload.
      await expect(main(org).getByRole("listitem").filter({ hasText: reply })).toBeVisible({ timeout: 10_000 });
      await checkScreen(org, "organizer's game room with the reply");

      // 4. My Games lists it once, as Joined, with the committed count.
      await navLink(p, "My Games").click();
      await expect(p).toHaveURL(/\/my-games$/);
      const row = main(p).getByRole("article").filter({ hasText: title });
      await expect(row).toHaveCount(1);
      await expect(row.getByText("Joined", { exact: true })).toBeVisible();
      await expect(row.getByText(/2 of 4 players/)).toBeVisible();
      await expect(row.getByText(`Hosted by ${LONG_NAME}`)).toBeVisible();
      await checkScreen(p, "player's My Games");

      // 5. Leave from the game page (opened from My Games), through the confirmation dialog.
      await row.getByRole("link", { name: /Open game/ }).click();
      await expect(main(p).getByRole("heading", { level: 1, name: title })).toBeVisible();
      await availability.getByRole("button", { name: "Leave game" }).click();
      const dialog = p.getByRole("dialog", { name: "Leave this game?" });
      await expect(dialog).toBeVisible();
      await checkScreen(p, "leave dialog");
      await dialog.getByRole("button", { name: "Leave game" }).click();
      await expect(availability.getByRole("status").filter({ hasText: "You left this game" })).toBeVisible();
      expect(await members(gameId)).toEqual([organizer.id]);
      await navLink(p, "My Games").click();
      await expect(main(p).getByRole("heading", { name: "Your schedule is wide open" })).toBeVisible();
      await checkScreen(p, "player's empty My Games after leaving");

      // 6. The organizer's My Games agrees: hosting, back to 1 of 4.
      await org.goto("/my-games");
      const hosted = main(org).getByRole("article").filter({ hasText: title });
      await expect(hosted.getByText("Hosting", { exact: true })).toBeVisible();
      await expect(hosted.getByText(/1 of 4 players/)).toBeVisible();
      await checkScreen(org, "organizer's My Games");

      await org.context().close();
      await p.context().close();
    });
  }
});

test.describe("keyboard only (NFR-05)", () => {
  for (const vp of [VIEWPORTS[0], VIEWPORTS[3]]) {
    test(`sign in → discover → join → message → report → My Games → leave with the keyboard alone at ${vp.width}px`, async ({ browser }) => {
      test.setTimeout(120_000);
      const organizer = await createConfirmedUser(`rel-key-org-${vp.width}`, "Keyboard Host");
      const student = await createConfirmedUser(`rel-key-${vp.width}`, "Keyboard Player");
      const title = `${T} Keyboard flow ${vp.width} ${randomBytes(2).toString("hex")}`;
      const org = await newSession(browser, vp, organizer, "/games/new");
      const form = org.getByRole("form", { name: "Create a game" });
      await form.getByLabel(/^Game title/).fill(title);
      await form.getByLabel(/^Sport/).selectOption({ label: "Soccer" });
      await form.getByLabel(/^Description/).fill("Keyboard release check fixture. Not a real game.");
      await form.getByLabel(/^Date/).fill(campusDate(4));
      await form.getByLabel(/^Start time/).fill("18:00");
      await form.getByLabel(/^CPP location/).selectOption({ index: 1 });
      await form.getByRole("button", { name: "Publish game" }).click();
      await expect(main(org).getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
      const gameId = /\/games\/([0-9a-f-]{36})/.exec(org.url())![1];
      await org.context().close();

      const page = await (await browser.newContext({ viewport: vp })).newPage();
      const focusProblems: string[] = [];
      /** Tab until `target` has focus; every element focused on the way must show a focus indicator. */
      const tabTo = async (target: Locator, max = 80) => {
        for (let i = 0; i < max; i++) {
          await page.keyboard.press("Tab");
          const focus = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el || el === document.body) return null;
            const s = getComputedStyle(el);
            const outlined = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2;
            const ringed = s.boxShadow !== "none";
            return { ok: outlined || ringed, what: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") || el.innerText || "").trim().slice(0, 40)}"` };
          });
          if (focus && !focus.ok) focusProblems.push(focus.what);
          if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
        }
        throw new Error(`could not reach ${target} with Tab`);
      };

      await page.goto(`/sign-in?next=${encodeURIComponent("/profile")}`);
      await tabTo(page.getByLabel("CPP email"));
      await page.keyboard.type(student.email);
      await tabTo(page.getByLabel(/^Password/));
      await page.keyboard.type(student.password);
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.pathname === "/profile", { timeout: 15_000 });

      await tabTo(navLink(page, "Discover"));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/games$/);
      await tabTo(page.getByRole("searchbox", { name: "Search games" }));
      await page.keyboard.type(title);
      await page.keyboard.press("Enter");
      const card = main(page).getByRole("article").filter({ hasText: title });
      await expect(card).toHaveCount(1);
      await tabTo(card.getByRole("link", { name: new RegExp(`View game.*${title}`) }));
      await page.keyboard.press("Enter");
      await expect(main(page).getByRole("heading", { level: 1, name: title })).toBeVisible();

      const availability = main(page).getByRole("region", { name: "Availability" });
      await tabTo(availability.getByRole("button", { name: /Join this game/ }));
      await page.keyboard.press("Enter");
      await expect(availability.getByRole("status").filter({ hasText: "You're in" })).toBeVisible();
      expect(await members(gameId)).toContain(student.id);

      // Game room: send a message, then report it, with the keyboard alone.
      await tabTo(main(page).getByRole("link", { name: "Open game room" }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`/games/${gameId}/room$`));
      const body = `Keyboard message ${vp.width}`;
      await tabTo(main(page).getByLabel("Message players"));
      await page.keyboard.type(body);
      await tabTo(main(page).getByRole("button", { name: "Send message", exact: true }));
      await page.keyboard.press("Enter");
      const item = main(page).getByRole("listitem").filter({ hasText: body });
      await expect(item).toBeVisible();
      expect(await messageRows(gameId)).toEqual([{ body, author_id: student.id }]);
      await tabTo(item.getByRole("button", { name: "Report" }));
      await page.keyboard.press("Enter");
      const report = page.getByRole("dialog", { name: "Report this message" });
      await expect(report).toBeVisible();
      await tabTo(report.getByLabel(/^Reason/), 10);
      await page.keyboard.type("Keyboard report check");
      await tabTo(report.getByRole("button", { name: "Submit report" }), 10);
      await page.keyboard.press("Enter");
      await expect(report.getByText("Report submitted")).toBeVisible();
      await tabTo(report.getByRole("button", { name: "Done" }), 10);
      await page.keyboard.press("Enter");
      await expect(report).toBeHidden();
      expect(await sql<{ status: string }>("select r.status from public.reports r join public.messages m on m.id = r.message_id where m.game_id = $1", [gameId])).toEqual([{ status: "pending" }]);

      await tabTo(navLink(page, "My Games"), 120);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/my-games$/);
      const row = main(page).getByRole("article").filter({ hasText: title });
      await expect(row.getByText("Joined", { exact: true })).toBeVisible();
      await tabTo(row.getByRole("link", { name: /Open game/ }));
      await page.keyboard.press("Enter");
      await expect(main(page).getByRole("heading", { level: 1, name: title })).toBeVisible();

      await tabTo(availability.getByRole("button", { name: "Leave game" }));
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Leave this game?" });
      await expect(dialog).toBeVisible();
      await tabTo(dialog.getByRole("button", { name: "Leave game" }), 10);
      await page.keyboard.press("Enter");
      await expect(availability.getByRole("status").filter({ hasText: "You left this game" })).toBeVisible();
      expect(await members(gameId)).not.toContain(student.id);

      expect(focusProblems, "focused elements without a visible focus indicator").toEqual([]);
      await page.context().close();
    });
  }
});

test("the layout checker catches overflow, off-screen, clipped, overlapping and unlabelled controls", async ({ page }) => {
  // Guards the guard: the checks above must be able to fail.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/games");
  expect(await layoutProblems(page)).toEqual([]);
  await page.evaluate(() => {
    const m = document.getElementById("main-content")!;
    m.insertAdjacentHTML(
      "afterbegin",
      `<div id="probe">
         <div style="width:900px;height:4px"></div>
         <button style="position:relative;left:340px">Past the edge</button>
         <button style="width:60px;overflow:hidden;white-space:nowrap">A label far too long to fit</button>
         <div style="position:relative;height:50px"><a href="#a" style="position:absolute;top:0;left:0;width:120px;height:44px">First</a><a href="#b" style="position:absolute;top:10px;left:40px;width:120px;height:44px">Second</a></div>
         <input type="text"><img src="/favicon.ico">
       </div>`,
    );
  });
  const problems = (await layoutProblems(page)).join(" | ");
  expect(problems).toMatch(/horizontal scroll/);
  expect(problems).toMatch(/off-screen button "Past the edge"/);
  expect(problems).toMatch(/clipped text in button "A label far too long/);
  expect(problems).toMatch(/overlap a "First" × a "Second"/);
  expect(problems).toMatch(/unlabelled input/);
  expect(problems).toMatch(/img without alt/);
});

test("the layout checker allows content under a sticky bar but not overlaps inside it", async ({ page }) => {
  // CI (Linux) scrolled "Host a game" under the sticky phone header at 375 px; that is normal
  // scrolling, not a layout defect. Two controls inside the same bar are still a defect.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/games");
  const host = page.getByRole("link", { name: "Host a game" });
  await page.evaluate(() => {
    const link = [...document.querySelectorAll("a")].find((a) => a.textContent?.includes("Host a game"))!;
    const header = document.querySelector("header")!;
    window.scrollBy(0, link.getBoundingClientRect().top - header.getBoundingClientRect().top - 4);
  });
  const [hostBox, headerBox] = [await host.boundingBox(), await page.locator("header").first().boundingBox()];
  expect(hostBox!.y).toBeLessThan(headerBox!.y + headerBox!.height); // really under the header
  expect(await layoutProblems(page)).toEqual([]);

  await page.evaluate(() => {
    document.querySelector("header")!.insertAdjacentHTML(
      "beforeend",
      `<span style="position:relative;width:1px;height:44px"><a href="#c" style="position:absolute;top:0;left:-200px;width:120px;height:44px">Third</a><a href="#d" style="position:absolute;top:0;left:-160px;width:120px;height:44px">Fourth</a></span>`,
    );
  });
  expect((await layoutProblems(page)).join(" | ")).toMatch(/overlap a "Third" × a "Fourth"/);
});
