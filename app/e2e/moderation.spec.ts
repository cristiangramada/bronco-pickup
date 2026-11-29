import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createConfirmedUser, sql, studentClient } from "./support/local-stack";

type User = Awaited<ReturnType<typeof createConfirmedUser>>;

function campusDate(days: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + days * 86_400_000),
  );
}

async function newSession(browser: Browser, user: User, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("CPP email").fill(user.email);
  await page.getByLabel(/^Password/).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 15_000 });
  return page;
}

/** A game with the organizer and one joined player, and one organizer message, through the real RPCs. */
async function gameWithMessage(organizer: User, player: User, body: string): Promise<string> {
  const host = await studentClient(organizer);
  const title = `Moderation fixture ${randomUUID().slice(0, 8)}`;
  const created = await host.rpc("create_game" as never, {
    p_input: {
      title, sport: "basketball", description: "E2E moderation fixture.", local_date: campusDate(3), local_time: "18:00",
      timezone: "America/Los_Angeles", utc_offset: null, location: "bric", skill_level: "all_levels", max_players: 6,
    },
    p_request_id: randomUUID(),
  } as never);
  if (created.error) throw new Error(`create_game failed: ${created.error.message}`);
  const [{ id: gameId }] = await sql<{ id: string }>("select id from public.games where title = $1", [title]);
  const joined = await (await studentClient(player)).rpc("join_game" as never, { p_game_id: gameId } as never);
  if (joined.error) throw new Error(`join_game failed: ${joined.error.message}`);
  const sent = await host.rpc("send_message" as never, { p_game_id: gameId, p_body: body, p_request_id: randomUUID() } as never);
  if (sent.error) throw new Error(`send_message failed: ${sent.error.message}`);
  return gameId;
}

test.describe("reporting and moderation (FR-12)", () => {
  test("a player reports a message, an administrator removes it, and it leaves the open room", async ({ browser }) => {
    const organizer = await createConfirmedUser("mod-host", "Mod Host");
    const player = await createConfirmedUser("mod-player", "Mod Player");
    const admin = await createConfirmedUser("mod-admin", "Mod Admin");
    await sql("select app_private.set_administrator($1, true)", [admin.email]);
    const body = `Offensive text ${randomUUID().slice(0, 8)}`;
    const reason = `Please remove ${randomUUID().slice(0, 8)}`;
    const gameId = await gameWithMessage(organizer, player, body);

    const playerPage = await newSession(browser, player, `/games/${gameId}/room`);
    await expect(playerPage.getByText(body)).toBeVisible();
    await playerPage.getByRole("listitem").filter({ hasText: body }).getByRole("button", { name: "Report" }).click();
    const reportDialog = playerPage.getByRole("dialog", { name: "Report this message" });
    await reportDialog.getByLabel(/^Reason/).fill(reason);
    await reportDialog.getByRole("button", { name: "Submit report" }).click();
    await expect(reportDialog.getByText("Report submitted")).toBeVisible();
    await reportDialog.getByRole("button", { name: "Done" }).click();

    const adminPage = await newSession(browser, admin, "/admin/reports");
    await expect(adminPage.getByRole("heading", { level: 1, name: "Reports", exact: true })).toBeVisible();
    await adminPage.getByRole("listitem").filter({ hasText: reason }).getByRole("button", { name: "Review" }).click();
    const reviewDialog = adminPage.getByRole("dialog", { name: "Review report" });
    await expect(reviewDialog.getByText(body)).toBeVisible();
    await reviewDialog.getByRole("button", { name: "Remove content" }).click();
    await expect(adminPage.getByText(reason)).toHaveCount(0);

    // The player's room is still open: polling drops the removed message without a reload.
    await expect(playerPage.getByText(body)).toHaveCount(0, { timeout: 10_000 });
    const rows = await sql<{ status: string }>("select status from public.reports where reason = $1", [reason]);
    expect(rows).toEqual([{ status: "removed" }]);
  });

  test("students don't see the administrator queue", async ({ browser }) => {
    const student = await createConfirmedUser("mod-student", "Mod Student");
    const page = await newSession(browser, student, "/admin/reports");
    await expect(page.getByRole("heading", { name: "You don't have access to this page" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Review" })).toHaveCount(0);
  });
});
