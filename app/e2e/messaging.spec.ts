import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createConfirmedUser, sql, studentClient } from "./support/local-stack";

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

async function newSession(browser: Browser, user: User, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, user, next);
  return page;
}

async function createGame(user: User): Promise<string> {
  const db = await studentClient(user);
  const { error } = await db.rpc("create_game" as never, {
    p_input: {
      title: `Messaging fixture ${randomUUID().slice(0, 8)}`,
      sport: "basketball",
      description: "E2E messaging fixture.",
      local_date: campusDate(3),
      local_time: "18:00",
      timezone: "America/Los_Angeles",
      utc_offset: null,
      location: "bric",
      skill_level: "all_levels",
      max_players: 6,
    },
    p_request_id: randomUUID(),
  } as never);
  if (error) throw new Error(`create_game failed: ${error.message}`);
  const rows = await sql<{ id: string }>("select id from public.games where organizer_id = $1 order by created_at desc limit 1", [user.id]);
  if (!rows[0]) throw new Error("game fixture was not created");
  return rows[0].id;
}

async function join(page: Page, gameId: string) {
  await page.goto(`/games/${gameId}`);
  await page.getByRole("button", { name: "Join this game", exact: true }).click();
  await expect(page.getByText("You're on the player list", { exact: true })).toBeVisible();
}

test.describe("game-room messaging (FR-10)", () => {
  test("two participants exchange persisted messages and receive polling updates", async ({ browser }) => {
    const organizer = await createConfirmedUser("message-organizer", "Message Organizer");
    const participant = await createConfirmedUser("message-participant", "Message Participant");
    const gameId = await createGame(organizer);
    const organizerPage = await newSession(browser, organizer, `/games/${gameId}`);
    const participantPage = await newSession(browser, participant, `/games/${gameId}`);
    await join(participantPage, gameId);
    await organizerPage.goto(`/games/${gameId}/room`);
    await participantPage.goto(`/games/${gameId}/room`);

    await organizerPage.getByLabel("Message players").fill("Hello from the organizer");
    await organizerPage.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(organizerPage.getByText("Hello from the organizer")).toBeVisible();
    await expect(participantPage.getByText("Hello from the organizer")).toBeVisible({ timeout: 8_000 });

    await participantPage.getByLabel("Message players").fill("Hello back");
    await participantPage.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(organizerPage.getByText("Message Participant")).toBeVisible({ timeout: 8_000 });
    await expect(organizerPage.getByText("Hello back")).toBeVisible();
  });

  test("leaving immediately removes room access", async ({ browser }) => {
    const organizer = await createConfirmedUser("message-leave-host");
    const participant = await createConfirmedUser("message-leave-player");
    const gameId = await createGame(organizer);
    const hostPage = await newSession(browser, organizer, `/games/${gameId}`);
    const playerPage = await newSession(browser, participant, `/games/${gameId}`);
    await join(playerPage, gameId);
    await hostPage.goto(`/games/${gameId}/room`);
    await hostPage.getByLabel("Message players").fill("Only current members should see this");
    await hostPage.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(hostPage.getByText("Only current members should see this")).toBeVisible();
    await playerPage.goto(`/games/${gameId}`);
    await playerPage.getByRole("button", { name: "Leave game", exact: true }).click();
    await playerPage.getByRole("dialog", { name: "Leave this game?" }).getByRole("button", { name: "Leave game", exact: true }).click();
    await playerPage.goto(`/games/${gameId}/room`);
    await expect(playerPage.getByText("Participants only", { exact: true })).toBeVisible();
    await expect(playerPage.getByText("Only current members should see this")).toHaveCount(0);
  });

  test("loads older message history", async ({ page }) => {
    const organizer = await createConfirmedUser("message-history");
    const gameId = await createGame(organizer);
    await sql(
      `insert into public.messages (game_id, author_id, body, request_id)
       select $1, $2, 'history-' || n::text, gen_random_uuid()
       from generate_series(0, 30) as n`,
      [gameId, organizer.id],
    );
    await signIn(page, organizer, `/games/${gameId}/room`);
    await expect(page.getByText("history-30")).toBeVisible();
    await page.getByRole("button", { name: "Load older messages", exact: true }).click();
    await expect(page.getByText("history-0")).toBeVisible();
  });

  test("a failed send can be retried without creating a duplicate", async ({ page }) => {
    const organizer = await createConfirmedUser("message-retry");
    const gameId = await createGame(organizer);
    await signIn(page, organizer, `/games/${gameId}/room`);
    await sql("update public.games set starts_at = now() - interval '1 minute' where id = $1", [gameId]);
    await page.getByLabel("Message players").fill("Retry this safely");
    await page.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "after the game starts" })).toBeVisible();
    await sql("update public.games set starts_at = now() + interval '1 hour' where id = $1", [gameId]);
    await page.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(page.locator("ol").getByText("Retry this safely", { exact: true })).toHaveCount(1);
    await expect.poll(async () => (await sql<{ n: string }>("select count(*) as n from public.messages where game_id = $1 and body = $2", [gameId, "Retry this safely"]))[0].n).toBe("1");
  });

  test("renders HTML-looking message text as text", async ({ page }) => {
    const organizer = await createConfirmedUser("message-escaping");
    const gameId = await createGame(organizer);
    const body = '<img src=x onerror="alert(1)">';
    await signIn(page, organizer, `/games/${gameId}/room`);
    await page.getByLabel("Message players").fill(body);
    await page.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(page.getByText(body, { exact: true })).toBeVisible();
    await expect(page.locator("img[onerror]")).toHaveCount(0);
  });
});
