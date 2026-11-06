import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { createConfirmedUser, sql } from "./support/local-stack";

/**
 * Stage 4 profiles and avatars (FR-02, D06, A03) through the production build, against the real
 * local Supabase Auth, database and Storage. Every save is checked again after a reload and in the
 * database, so nothing here can pass on client state alone.
 */

const SIDEBAR = "aside";
const CARD_PHOTO = "Your photo, shown to signed-in students";

async function signInTo(page: Page, user: { email: string; password: string }, next = "/profile") {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("CPP email").fill(user.email);
  await page.getByLabel(/^Password/).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "Your player card", level: 1 })).toBeVisible();
}

async function profileRow(id: string) {
  const rows = await sql<{ display_name: string; bio: string; preferred_sports: string[]; skill_levels: Record<string, string>; avatar_path: string | null; role: string }>(
    "select display_name, bio, preferred_sports, skill_levels, avatar_path, role from public.profiles where id = $1",
    [id],
  );
  return rows[0];
}

async function jpegWithExif(): Promise<Buffer> {
  return sharp({ create: { width: 640, height: 480, channels: 3, background: "#178366" } })
    .withExif({ IFD0: { Copyright: "E2E-SECRET-EXIF" } })
    .jpeg()
    .toBuffer();
}

const form = (page: Page) => page.getByRole("form", { name: "Edit your profile" });
const save = (page: Page) => form(page).getByRole("button", { name: "Save profile" });

test.describe("profile editing", () => {
  test("edits persist across reloads and update the shell", async ({ page }) => {
    const user = await createConfirmedUser("pf-edit", "Original Name");
    await signInTo(page, user);

    // Private account fields are shown to the owner only and are not editable.
    await expect(page.getByText(user.email)).toBeVisible();
    await expect(page.getByRole("textbox", { name: /email/i })).toHaveCount(0);
    await expect(page.getByText(/games joined|games hosted/i)).toHaveCount(0); // no invented counts

    await form(page).getByLabel("Display name").fill("Maya Rodriguez");
    await form(page).getByLabel("Short bio").fill("CS student.\nAfter-class tennis and weekend hoops.");
    await form(page).getByRole("checkbox", { name: "Tennis", exact: true }).check();
    await form(page).getByRole("checkbox", { name: "Basketball", exact: true }).check();
    await form(page).getByLabel("Tennis level").selectOption("intermediate");
    await form(page).getByLabel("Basketball level").selectOption("beginner");
    await save(page).click();

    await expect(page.getByRole("status").filter({ hasText: "Profile saved." })).toBeVisible();
    await expect(page.locator(SIDEBAR).getByText("Maya Rodriguez", { exact: true })).toBeVisible();
    await expect(page.locator(SIDEBAR).getByText("MR", { exact: true })).toBeVisible();

    await page.reload();
    await expect(form(page).getByLabel("Display name")).toHaveValue("Maya Rodriguez");
    await expect(form(page).getByLabel("Short bio")).toHaveValue("CS student.\nAfter-class tennis and weekend hoops.");
    await expect(form(page).getByRole("checkbox", { name: "Tennis", exact: true })).toBeChecked();
    await expect(form(page).getByRole("checkbox", { name: "Basketball", exact: true })).toBeChecked();
    await expect(form(page).getByRole("checkbox", { name: "Soccer", exact: true })).not.toBeChecked();
    await expect(form(page).getByLabel("Tennis level")).toHaveValue("intermediate");
    await expect(form(page).getByLabel("Basketball level")).toHaveValue("beginner");

    expect(await profileRow(user.id)).toEqual({
      display_name: "Maya Rodriguez",
      bio: "CS student.\nAfter-class tennis and weekend hoops.",
      preferred_sports: ["basketball", "tennis"],
      skill_levels: { basketball: "beginner", tennis: "intermediate" },
      avatar_path: null,
      role: "student",
    });

    // Unchecking a sport drops its level too.
    await form(page).getByRole("checkbox", { name: "Basketball", exact: true }).uncheck();
    await expect(form(page).getByLabel("Basketball level")).toHaveCount(0);
    await save(page).click();
    await expect(page.getByRole("status").filter({ hasText: "Profile saved." })).toBeVisible();
    await expect.poll(async () => (await profileRow(user.id)).skill_levels).toEqual({ tennis: "intermediate" });
  });

  test("validation errors are explained, focused, and keep what was typed", async ({ page }) => {
    const user = await createConfirmedUser("pf-invalid", "Valid Name");
    await signInTo(page, user);
    await form(page).getByLabel("Display name").fill("   ");
    await form(page).getByLabel("Short bio").fill("Keep this text");
    await form(page).getByRole("checkbox", { name: "Soccer", exact: true }).check();
    await save(page).click();

    const summary = page.locator("main").getByRole("alert").filter({ hasText: "Some details need attention." });
    await expect(summary).toBeVisible();
    await expect(summary.locator("xpath=..")).toBeFocused();
    await expect(form(page).getByLabel("Display name")).toHaveAttribute("aria-invalid", "true");
    await expect(form(page).getByText("Enter the name other players will see.")).toBeVisible();
    await expect(form(page).getByText("Choose your level for Soccer.")).toBeVisible();
    await expect(form(page).getByLabel("Short bio")).toHaveValue("Keep this text");
    await expect(form(page).getByRole("checkbox", { name: "Soccer", exact: true })).toBeChecked();
    expect((await profileRow(user.id)).display_name).toBe("Valid Name");
    await expect(page.locator(SIDEBAR).getByText("Valid Name", { exact: true })).toBeVisible();
  });

  test("works with the keyboard alone", async ({ page }) => {
    const user = await createConfirmedUser("pf-keys", "Key Board");
    await signInTo(page, user);
    const tennis = form(page).getByRole("checkbox", { name: "Tennis", exact: true });
    await tennis.focus();
    await page.keyboard.press("Space");
    await expect(tennis).toBeChecked();
    const level = form(page).getByLabel("Tennis level");
    await expect(level).toBeVisible();
    // Tennis is followed by Flag Football and Frisbee, then the new level select.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(level).toBeFocused();
    await page.keyboard.press("ArrowDown"); // "Choose a level" → Beginner
    await expect(level).toHaveValue("beginner");
    await save(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Profile saved." })).toBeVisible();
    expect((await profileRow(user.id)).skill_levels).toEqual({ tennis: "beginner" });
  });
});

test.describe("avatars", () => {
  test("upload, replace and remove; the photo is re-encoded, private and persists", async ({ page, browser }) => {
    const user = await createConfirmedUser("pf-avatar", "Avery Chen");
    await signInTo(page, user);
    await expect(page.getByRole("img", { name: "Avery Chen (no photo)" })).toHaveText("AC");

    const input = page.getByLabel(/Add a photo/);
    await input.setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: await jpegWithExif() });
    await expect(page.getByText("Preview: not saved yet")).toBeVisible();
    await page.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Photo added." })).toBeVisible();

    const photo = page.getByRole("img", { name: CARD_PHOTO });
    await expect(photo).toBeVisible();
    const src = (await photo.getAttribute("src"))!;
    expect(src).toMatch(new RegExp(`^/api/avatars/${user.id}/[0-9a-f-]{36}\\.webp$`));
    await expect(page.locator(`${SIDEBAR} img[src="${src}"]`)).toHaveCount(1);

    // The served file is a metadata-free WebP, with headers that keep it an image.
    const res = await page.request.get(src);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/webp");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["cache-control"]).toContain("private");
    const body = await res.body();
    expect(body.includes("E2E-SECRET-EXIF")).toBe(false);
    expect((await sharp(body).metadata()).exif).toBeUndefined();

    // Visitors get nothing (A03); another signed-in student can see it.
    const visitor = await browser.newContext();
    expect((await visitor.request.get(src)).status()).toBe(404);
    await visitor.close();
    const other = await createConfirmedUser("pf-viewer", "Other Viewer");
    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await signInTo(otherPage, other);
    expect((await otherPage.request.get(src)).status()).toBe(200);
    await otherContext.close();

    await page.reload();
    await expect(page.getByRole("img", { name: CARD_PHOTO })).toHaveAttribute("src", src);

    // Replace: a new object, and the old one is gone.
    const png = await sharp({ create: { width: 300, height: 300, channels: 4, background: "#ffb81c" } }).png().toBuffer();
    await page.getByLabel(/Replace photo/).setInputFiles({ name: "new.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Photo replaced." })).toBeVisible();
    await expect(page.getByRole("img", { name: CARD_PHOTO })).not.toHaveAttribute("src", src);
    expect((await page.request.get(src)).status()).toBe(404);
    const current = (await profileRow(user.id)).avatar_path!;
    expect(await sql("select name from storage.objects where bucket_id = 'avatars' and name like $1", [`${user.id}/%`])).toEqual([{ name: current }]);

    // Remove: initials again, nothing left in Storage.
    await page.getByRole("button", { name: "Remove photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Photo removed." })).toBeVisible();
    await expect(page.getByRole("img", { name: "Avery Chen (no photo)" })).toBeVisible();
    await expect(page.locator(`${SIDEBAR} img`)).toHaveCount(0);
    expect((await profileRow(user.id)).avatar_path).toBeNull();
    expect(await sql("select name from storage.objects where bucket_id = 'avatars' and name like $1", [`${user.id}/%`])).toEqual([]);
    await page.reload();
    await expect(page.getByRole("img", { name: "Avery Chen (no photo)" })).toBeVisible();
  });

  test("refuses unsupported, disguised and oversized files with clear messages", async ({ page }) => {
    const user = await createConfirmedUser("pf-badfile", "Bad File");
    await signInTo(page, user);
    const input = page.getByLabel(/Add a photo/);
    const upload = page.getByRole("button", { name: "Upload photo" });

    // SVG: caught in the browser (fast feedback)…
    await input.setInputFiles({ name: "x.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>") });
    await expect(page.getByText("Choose a JPEG, PNG or WebP image.")).toBeVisible();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(upload).toBeDisabled();

    // …too big: also caught in the browser.
    await input.setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(2 * 1024 * 1024 + 10, 0xff) });
    await expect(page.getByText("Choose an image of 2 MB or less.")).toBeVisible();
    await expect(upload).toBeDisabled();

    // A script disguised as a PNG passes the browser check but not the server's content check.
    await input.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>") });
    await expect(upload).toBeEnabled();
    await upload.click();
    const refused = page.getByRole("alert").filter({ hasText: "Photo not changed" });
    await expect(refused).toBeVisible();
    await expect(refused).toContainText("Choose a JPEG, PNG or WebP image.");
    expect((await profileRow(user.id)).avatar_path).toBeNull();
    expect(await sql("select name from storage.objects where bucket_id = 'avatars' and name like $1", [`${user.id}/%`])).toEqual([]);
  });

  test("accepts a real photo close to the 2 MB limit (above the default 1 MB action body limit)", async ({ page }) => {
    const user = await createConfirmedUser("pf-large", "Large Photo");
    await signInTo(page, user);
    // Random noise barely compresses, so this PNG is ~1.7 MB.
    const side = 760;
    const noise = Buffer.from(Array.from({ length: side * side * 3 }, () => Math.floor(Math.random() * 256)));
    const png = await sharp(noise, { raw: { width: side, height: side, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
    expect(png.length).toBeGreaterThan(1.5 * 1024 * 1024);
    expect(png.length).toBeLessThan(2 * 1024 * 1024);
    await page.getByLabel(/Add a photo/).setInputFiles({ name: "large.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Photo added." })).toBeVisible({ timeout: 15_000 });
    expect((await profileRow(user.id)).avatar_path).toMatch(new RegExp(`^${user.id}/`));
  });

  test("the avatar route reveals nothing for malformed paths", async ({ request }) => {
    for (const path of ["/api/avatars/x/y.webp", "/api/avatars/00000000-0000-4000-8000-000000000000/../secret", "/api/avatars/00000000-0000-4000-8000-000000000000/00000000-0000-4000-8000-000000000000.webp"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(404);
      expect(res.headers()["content-type"] ?? "", path).not.toContain("image");
    }
  });
});

test.describe("profile accessibility and layout", () => {
  test("no serious axe violations, including the error state", async ({ page }) => {
    const user = await createConfirmedUser("pf-axe", "Axe Student");
    await signInTo(page, user);
    await form(page).getByRole("checkbox", { name: "Volleyball", exact: true }).check();
    let results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
    await form(page).getByLabel("Display name").fill("");
    await save(page).click();
    await expect(page.locator("main").getByRole("alert").first()).toBeVisible();
    results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });

  for (const width of [375, 768, 1024, 1440]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      const user = await createConfirmedUser(`pf-w${width}`, "A Rather Long Display Name For Layout Testing Purposes");
      await page.setViewportSize({ width, height: 900 });
      await signInTo(page, user);
      await form(page).getByRole("checkbox", { name: "Rock Climbing", exact: true }).check();
      await form(page).getByRole("checkbox", { name: "Flag Football", exact: true }).check();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
