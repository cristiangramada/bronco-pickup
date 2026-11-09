#!/usr/bin/env node
/**
 * Assignment 2 screenshots (Stage 9): every implemented screen at desktop (1440×900) and phone
 * (375×812, 2× pixels), taken from a RUNNING PRODUCTION BUILD against the LOCAL Supabase stack with
 * the demo data from `npm run db:seed`.
 *
 *   npm run db:reset && npm run db:seed          # pristine local demo data
 *   npm run build && npm start -- -p 3100        # in another terminal
 *   node --env-file=.env.local scripts/capture-screenshots.mjs <outDir> [http://localhost:3100]
 *
 * Every image gets a caption bar on top that says what it shows:
 *  - LOCAL DEMO DATA: seeded sample accounts ("(local demo)") and games, not real people or events;
 *  - REAL OPERATION: an action performed through the app's own controls in this run (sign-in, join,
 *    leave, create, edit, server-side validation) and saved in (or refused by) the local database;
 *  - PENDING FEATURE: a labelled placeholder for final-project work (FR-10 messaging, FR-12 moderation).
 *
 * Each pass signs in through the sign-in form as the demo accounts (password: LOCAL_SEED_PASSWORD),
 * joins and leaves one game, and creates and edits one game, which it deletes again at the end of the
 * pass (direct SQL, local stack only). Prints no passwords or keys.
 */
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import pg from "pg";
import sharp from "sharp";

const outDir = resolve(process.argv[2] ?? "screenshots");
const base = (process.argv[3] ?? "http://localhost:3100").replace(/\/$/, "");
const password = process.env.LOCAL_SEED_PASSWORD ?? "";

function fail(message) {
  console.error(`capture-screenshots: ${message}`);
  process.exit(1);
}
const isLocal = (url) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(new URL(url).hostname);
if (!isLocal(base)) fail("refusing to capture anything but a local server.");
if (password.length < 8) fail("set LOCAL_SEED_PASSWORD in app/.env.local (run with node --env-file=.env.local).");
const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).replace(/^[^{]*/, ""));
if (!isLocal(status.DB_URL)) fail("refusing to use a non-local database.");

const db = new pg.Client({ connectionString: status.DB_URL });
await db.connect();
const gameId = async (title) => {
  const { rows } = await db.query("select id from public.games where title = $1 and status = 'active' order by created_at limit 1", [title]);
  if (!rows[0]) fail(`seeded game "${title}" not found: run npm run db:seed`);
  return rows[0].id;
};
const IDS = {
  hoops: await gameId("After-class 5v5 Basketball"),
  pickle: await gameId("Advanced Pickleball"),
  frisbee: await gameId("Lunchtime Frisbee"),
  tennis: await gameId("Doubles Tennis"),
};

const KIND = {
  demo: { label: "LOCAL DEMO DATA", detail: "Seeded sample accounts and games (npm run db:seed) on the local stack. Not real students or events.", color: "#ffd66c" },
  real: { label: "REAL OPERATION", detail: "Done through the app's own controls in this run and saved in (or refused by) the local database. Demo accounts.", color: "#7ee0b5" },
  pending: { label: "PENDING FEATURE", detail: "Labelled placeholder: this requirement is final-project work, not part of the Assignment 2 release.", color: "#ffb4a8" },
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Greedy word wrap for the caption (monospace-ish estimate, good enough for a caption bar). */
function wrap(text, maxChars) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    if ((line + " " + word).trim().length > maxChars) {
      lines.push(line.trim());
      line = word;
    } else line += ` ${word}`;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

async function caption(png, { title, kind, note }, scale) {
  const img = sharp(png);
  const { width } = await img.metadata();
  const k = KIND[kind];
  const pad = 14 * scale;
  const size = 15 * scale;
  const small = 13 * scale;
  const perLine = Math.floor(width / (small * 0.56)) - 4;
  const lines = [...wrap(`${k.detail}${note ? ` ${note}` : ""}`, perLine)];
  const titleLines = wrap(title, Math.floor(width / (size * 0.6)) - 4);
  const height = pad * 2 + titleLines.length * size * 1.35 + lines.length * small * 1.4 + 4 * scale;
  let y = pad + size;
  const parts = titleLines.map((t, i) => {
    const out = `<text x="${pad}" y="${y}" font-size="${size}" font-weight="700" fill="${i === 0 ? k.color : "#ffffff"}">${esc(t)}</text>`;
    y += size * 1.35;
    return out;
  });
  y += 2 * scale;
  for (const l of lines) {
    parts.push(`<text x="${pad}" y="${y}" font-size="${small}" fill="#e8f1ed">${esc(l)}</text>`);
    y += small * 1.4;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.ceil(height)}"><rect width="100%" height="100%" fill="#123a30"/><g font-family="Segoe UI, Arial, sans-serif">${parts.join("")}</g></svg>`;
  const bar = await sharp(Buffer.from(svg)).png().toBuffer();
  return sharp(png)
    .extend({ top: Math.ceil(height), background: "#123a30" })
    .composite([{ input: bar, top: 0, left: 0 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const VIEWPORTS = [
  { key: "desktop", label: "desktop 1440 px", viewport: { width: 1440, height: 900 }, scale: 1 },
  { key: "phone", label: "phone 375 px", viewport: { width: 375, height: 812 }, scale: 2 },
];

const index = [];
const browser = await chromium.launch();

for (const vp of VIEWPORTS) {
  const dir = join(outDir, vp.key);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const newPage = async () => (await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.scale })).newPage();

  async function shot(page, slug, title, kind, note = "") {
    n += 1;
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    // A full-page capture draws sticky bars at the current scroll position, and a link focused by
    // the previous step (e.g. "Skip to main content") would show its focus state. Start from the
    // top with nothing focused, unless a dialog is open (it keeps focus and its own position).
    await page.evaluate(async () => {
      if (document.querySelector("dialog[open]")) return;
      document.activeElement?.blur?.();
      window.scrollTo(0, 0);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const file = `${String(n).padStart(2, "0")}-${slug}.png`;
    const full = `${String(n).padStart(2, "0")}. ${title} — ${vp.label}`;
    // A full-page capture would draw the phone's fixed bottom navigation wherever the first screen
    // ended, on top of the content. Pin it to the end of the page for the capture only.
    const style = await page.addStyleTag({
      content: "html{position:relative} nav[aria-label='Primary'].fixed{position:absolute!important;top:auto!important;bottom:10px!important}",
    });
    const png = await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" });
    await style.evaluate((el) => el.remove());
    writeFileSync(join(dir, file), await caption(png, { title: full, kind, note }, vp.scale));
    index.push({ viewport: vp.key, file: `${vp.key}/${file}`, title, kind, note });
    console.log(`  ${vp.key}/${file}`);
  }

  async function signIn(page, email, next) {
    await page.goto(`${base}/sign-in?next=${encodeURIComponent(next)}`);
    await page.getByLabel("CPP email").fill(email);
    await page.getByLabel(/^Password/).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 20_000 });
  }

  // --- Visitor (not signed in) -------------------------------------------------------------------
  const visitor = await newPage();
  await visitor.goto(`${base}/games`);
  await shot(visitor, "discover-visitor", "Discover games (visitor)", "demo");
  await visitor.goto(`${base}/games/${IDS.hoops}`);
  await shot(visitor, "game-details-visitor", "Game details as a visitor (counts only, sign in to join)", "demo");
  await visitor.goto(`${base}/sign-in`);
  await shot(visitor, "sign-in", "Sign in", "demo", "No account data on this screen.");
  await visitor.goto(`${base}/register`);
  await shot(visitor, "register", "Register (exact @cpp.edu addresses only)", "demo", "No account data on this screen.");
  await visitor.getByLabel(/Display name/).fill("Sample Student");
  await visitor.getByLabel(/CPP email/).fill("sample.student@gmail.com");
  await visitor.getByLabel(/^Password/).fill("short");
  await visitor.getByRole("button", { name: "Create account" }).click();
  await visitor.getByText("Some details need attention.").waitFor();
  await shot(visitor, "register-validation", "Register: server-side validation errors", "real", "Refused by the server: nothing was saved.");
  await visitor.goto(`${base}/forgot-password`);
  await shot(visitor, "forgot-password", "Forgot password", "demo", "No account data on this screen.");
  await visitor.goto(`${base}/games/00000000-0000-4000-8000-000000000000`);
  await shot(visitor, "game-unavailable", "A missing or removed game", "demo");
  await visitor.context().close();

  // --- Demo Student B -------------------------------------------------------------------------------
  const b = await newPage();
  await signIn(b, "demo-student-b@cpp.edu", "/games");
  await shot(b, "discover-signed-in", "Discover games (signed in as Demo Student B)", "real", "Signed in through the sign-in form.");
  await b.goto(`${base}/games?skill=intermediate&availability=open`);
  // The panel starts open when a panel filter is active; clicking would close it.
  const filtersButton = b.getByRole("button", { name: /^Filters/ });
  if ((await filtersButton.getAttribute("aria-expanded")) !== "true") await filtersButton.click();
  await b.getByRole("combobox", { name: /Skill level/ }).waitFor();
  await shot(b, "discover-filters", "Discover: filters (intermediate, open spots) with the filter panel open", "demo");
  await b.goto(`${base}/games?q=soccer`);
  await shot(b, "discover-search", "Discover: search for “soccer”", "demo");
  await b.goto(`${base}/games?q=curling`);
  await shot(b, "discover-empty", "Discover: no matching games", "demo");
  await b.goto(`${base}/games/${IDS.pickle}`);
  await shot(b, "game-details-open", "Game details: open game with Join (signed in)", "demo");
  const availability = b.getByRole("main").getByRole("region", { name: "Availability" });
  await availability.getByRole("button", { name: /Join this game/ }).click();
  await availability.getByText("You're in").waitFor();
  await shot(b, "game-joined", "Joined: Demo Student B joined “Advanced Pickleball”", "real", "Saved to the local database; the roster and counts are re-read from it.");
  await availability.getByRole("button", { name: "Leave game" }).click();
  await b.getByRole("dialog", { name: "Leave this game?" }).waitFor();
  await shot(b, "leave-dialog", "Leave confirmation dialog", "demo", "Nothing changes until Leave game is confirmed.");
  await b.getByRole("dialog", { name: "Leave this game?" }).getByRole("button", { name: "Leave game" }).click();
  await availability.getByText("You left this game").waitFor();
  await shot(b, "game-left", "Left the game: spot freed", "real", "Removed from the local database.");
  await b.goto(`${base}/games/${IDS.frisbee}`);
  await shot(b, "game-details-full", "Game details: a full game (Join disabled)", "demo");
  await b.goto(`${base}/my-games`);
  await shot(b, "my-games-upcoming", "My Games: Upcoming (Demo Student B)", "demo");
  await b.goto(`${base}/my-games?view=hosting`);
  await shot(b, "my-games-hosting-empty", "My Games: Hosting, nothing hosted yet", "demo");
  await b.goto(`${base}/profile`);
  await shot(b, "profile", "Profile: name, bio, preferred sports and skill levels, optional photo", "demo");
  await b.goto(`${base}/games/${IDS.tennis}/room`);
  await shot(b, "game-room-pending", "Game room (FR-10 messaging)", "pending");
  await b.context().close();

  // --- Demo Organizer A ---------------------------------------------------------------------------
  const a = await newPage();
  await signIn(a, "demo-organizer-a@cpp.edu", "/my-games?view=hosting");
  await shot(a, "my-games-hosting", "My Games: Hosting (Demo Organizer A)", "demo");
  await a.goto(`${base}/games/new`);
  await shot(a, "create-game", "Create a game", "demo");
  await a.getByRole("form", { name: "Create a game" }).getByRole("button", { name: "Publish game" }).click();
  await a.getByText(/need attention/).first().waitFor();
  await shot(a, "create-game-validation", "Create a game: validation errors", "real", "Refused: nothing was saved.");
  const form = a.getByRole("form", { name: "Create a game" });
  const title = `Sunset Pickleball (local demo, ${vp.key})`;
  await form.getByLabel(/^Game title/).fill(title);
  await form.getByLabel(/^Sport/).selectOption({ label: "Pickleball" });
  await form.getByLabel(/^Maximum players/).fill("6");
  await form.getByLabel(/^Description/).fill("Created through the form for the Assignment 2 screenshots (local demo). Not a real event.");
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + 4 * 86_400_000));
  await form.getByLabel(/^Date/).fill(date);
  await form.getByLabel(/^Start time/).fill("18:30");
  await form.getByLabel(/^CPP location/).selectOption({ label: "Tennis Courts" });
  await form.getByRole("button", { name: "Publish game" }).click();
  await a.getByRole("heading", { level: 1, name: title }).waitFor({ timeout: 20_000 });
  const createdId = /\/games\/([0-9a-f-]{36})/.exec(a.url())[1];
  await shot(a, "game-published", "Game published by Demo Organizer A", "real", "Saved to the local database (removed again after this screenshot pass).");
  await a.getByRole("link", { name: "Edit game" }).click();
  await a.getByRole("form", { name: "Edit game" }).waitFor();
  await shot(a, "edit-game", "Edit game (organizer only)", "demo");
  await a.getByRole("form", { name: "Edit game" }).getByLabel(/^Maximum players/).fill("8");
  await a.getByRole("form", { name: "Edit game" }).getByRole("button", { name: "Save changes" }).click();
  await a.getByText("Changes saved").first().waitFor({ timeout: 20_000 });
  await shot(a, "game-saved", "Changes saved: capacity raised to 8, “Updated” note shown", "real", "Saved to the local database.");
  await a.context().close();

  // --- Demo Admin D -------------------------------------------------------------------------------
  const d = await newPage();
  await signIn(d, "demo-admin-d@cpp.edu", "/admin/reports");
  await shot(d, "admin-reports-pending", "Administrator reports (FR-12 moderation)", "pending", "The page checks the administrator role; the moderation tools are not built yet.");
  await d.getByRole("button", { name: "Sign out" }).first().click();
  await d.waitForURL(/signed_out=1/);
  await shot(d, "signed-out", "Signed out", "real", "The session was ended through the Sign out button.");
  await d.context().close();

  await db.query("delete from public.games where id = $1", [createdId]);
}

await browser.close();
await db.end();

const rows = index.map((r) => `| ${r.viewport} | [${r.file}](${r.file}) | ${r.title} | ${KIND[r.kind].label} | ${r.note} |`);
writeFileSync(
  join(outDir, "README.md"),
  [
    "# Bronco Pickup — Assignment 2 screenshots",
    "",
    `Captured ${new Date().toISOString().slice(0, 10)} with \`app/scripts/capture-screenshots.mjs\` from a production build (\`next build\` + \`next start\`) against the **local** Supabase stack (Docker), Chromium. Desktop 1440×900; phone 375×812 at 2× pixels. Full-page captures: on the phone captures the bottom navigation bar, which stays fixed at the bottom edge of the screen while scrolling, is drawn once at the end of the page.`,
    "",
    "Each image has a caption bar on top:",
    "",
    `- **${KIND.demo.label}**: ${KIND.demo.detail}`,
    `- **${KIND.real.label}**: ${KIND.real.detail}`,
    `- **${KIND.pending.label}**: ${KIND.pending.detail}`,
    "",
    "The demo accounts (`demo-*@cpp.edu`, display names ending in “(local demo)”) and games exist only in the local database; game descriptions say “Local demo game … Not a real event.”",
    "",
    "| Width | File | Screen | Caption | Note |",
    "|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n"),
);
console.log(`capture-screenshots: ${index.length} screenshots in ${outDir}`);
