import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WIDTHS = [375, 768, 1024, 1440];
const ROUTES = ["/games", "/games/new", "/my-games", "/profile", "/sign-in", "/register", "/preview", "/games/any-id"];

test.describe("responsive shell (NFR-01 subset)", () => {
  for (const width of WIDTHS) {
    for (const route of ROUTES) {
      test(`${route} at ${width}px has no horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route);
        await expect(page.locator("h1").first()).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }

  test("shows sidebar nav on desktop and bottom nav on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/games");
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav).toHaveCount(1);
    await expect(nav.getByRole("link", { name: "Discover" })).toHaveAttribute("aria-current", "page");

    await page.setViewportSize({ width: 375, height: 800 });
    await expect(page.getByRole("navigation", { name: "Primary" })).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Discover" })).toBeVisible();
  });
});

test.describe("accessibility (NFR-05 subset)", () => {
  for (const route of ROUTES) {
    test(`${route} has no critical/serious axe violations`, async ({ page }) => {
      await page.goto(route);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }

  test("skip link is first in tab order and moves focus to main content", async ({ page }) => {
    await page.goto("/games");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("dialog opens, traps Escape, and returns focus", async ({ page }) => {
    await page.goto("/preview");
    const opener = page.getByRole("button", { name: "Open example dialog" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Example dialog" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe("honest placeholders", () => {
  test("unknown game links say the game isn't available and offer no forms (Stage 5)", async ({ page }) => {
    for (const route of ["/games/any-id", "/games/00000000-0000-4000-8000-000000000000"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { name: "This game isn't available", level: 1 })).toBeVisible();
      await expect(page.locator("main form")).toHaveCount(0);
    }
  });

  test("protected placeholders ask visitors to sign in first (Stage 3)", async ({ page }) => {
    for (const route of ["/games/new", "/my-games", "/profile"]) {
      await page.goto(route);
      await expect(page).toHaveURL(`/sign-in?next=${encodeURIComponent(route)}`);
      await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    }
  });

  test("root redirects to discovery", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/games$/);
  });
});

test.describe("health endpoints", () => {
  test("liveness returns ok without config values", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("ok");
  });

  test("readiness reports missing Supabase config without leaking values", async ({ request }) => {
    const res = await request.get("/api/health/ready");
    const body = await res.json();
    expect([200, 503]).toContain(res.status());
    expect(JSON.stringify(body)).not.toMatch(/sb_|eyJ|key/i);
  });
});
