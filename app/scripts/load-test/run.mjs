// NFR-02 load test (Stage 13): 25 simultaneous signed-in students against a running Bronco Pickup.
//
//   BP_LOAD_BASE_URL=https://bronco-pickup-staging.vercel.app \
//   BP_LOAD_SUPABASE_URL=https://<ref>.supabase.co BP_LOAD_PUBLISHABLE_KEY=<publishable key> \
//   BP_LOAD_OUT=<folder outside the repository> node scripts/load-test/run.mjs
//
// Needs the accounts from create-accounts.template.sql (bp-loadtest-01 … -26) and BP_LOAD_PASSWORD
// (environment or app/.env.local). Uses only the publishable key and the students' own sessions;
// it never reads the secret key. Remove everything afterwards with cleanup.sql.
//
// What it does:
//  1. Signs each account in once (sessions cached in BP_LOAD_OUT, so a re-run within the hour doesn't
//     sign in again and stays clear of Auth's sign-in rate limit).
//  2. Setup, not measured: accounts 01–10 each publish one "LOAD TEST" game (idempotent) with one
//     message; account 26 joins game 01 for the page-load browser.
//  3. Finds the Server Action ids in the deployed JavaScript, the same ids the browser uses.
//  4. Warm-up, not measured: each route once. Network baseline: 10 × GET /api/health (no database).
//  5. Load, measured: accounts 01–25 start together and each runs BP_LOAD_ROUNDS rounds of the
//     workflow on another organizer's game, as the app's own HTTP requests with the session cookie:
//     game list (GET /games) → details (GET /games/[id]) → join (Server Action) → game room
//     (GET /games/[id]/room) → send message (Server Action) → 2 × poll (Server Action, 1 s apart) →
//     My Games (GET /my-games) → leave (Server Action), with 250–1000 ms think time between steps.
//     Every response is checked (status, and content: the game title, the message box, "ok":true).
//  6. At the same time, a Chromium browser on a throttled "broadband" connection (25 Mbit/s down,
//     3 Mbit/s up, 40 ms minimum latency, empty cache) times initial page loads to the load event.
//  7. Writes results.json and summary.md to BP_LOAD_OUT; exits 1 if a criterion fails.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const here = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.BP_LOAD_PASSWORD && fs.existsSync(path.join(here, "../../.env.local"))) process.loadEnvFile(path.join(here, "../../.env.local"));

const BASE = process.env.BP_LOAD_BASE_URL?.replace(/\/$/, "");
const SUPABASE_URL = process.env.BP_LOAD_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.BP_LOAD_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const PASSWORD = process.env.BP_LOAD_PASSWORD;
const OUT = process.env.BP_LOAD_OUT;
const USERS = Number(process.env.BP_LOAD_USERS ?? 25);
const ROUNDS = Number(process.env.BP_LOAD_ROUNDS ?? 8);
const GAMES = 10;
const PAGE_SAMPLES = Number(process.env.BP_LOAD_PAGE_SAMPLES ?? 5);
const LIMIT_MS = 2_000;
const PAGE_LIMIT_MS = 3_000;
const THROTTLE = { offline: false, latency: 40, downloadThroughput: (25_000_000 / 8) | 0, uploadThroughput: (3_000_000 / 8) | 0 };

if (!BASE || !SUPABASE_URL || !KEY || !PASSWORD || !OUT) {
  throw new Error("Set BP_LOAD_BASE_URL, BP_LOAD_OUT and BP_LOAD_PASSWORD; BP_LOAD_SUPABASE_URL and BP_LOAD_PUBLISHABLE_KEY for a hosted app.");
}
const local = (u) => /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(u);
if (local(BASE) !== local(SUPABASE_URL)) throw new Error("BP_LOAD_BASE_URL and the Supabase URL must both be local or both hosted.");
if (/^sb_secret_/.test(KEY)) throw new Error("Use the publishable key, never the secret key.");
fs.mkdirSync(OUT, { recursive: true });
if (path.resolve(OUT).startsWith(path.resolve(here, "../../.."))) throw new Error("BP_LOAD_OUT must be outside the repository (it holds session tokens).");

const email = (n) => `bp-loadtest-${String(n).padStart(2, "0")}@cpp.edu`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const think = () => sleep(250 + Math.random() * 750);
const stableUuid = (seed) => {
  const h = createHash("sha256").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- sessions
const sessionFile = path.join(OUT, `sessions-${new URL(SUPABASE_URL).host}.json`);
const cache = fs.existsSync(sessionFile) ? JSON.parse(fs.readFileSync(sessionFile, "utf8")) : {};

async function session(n) {
  const address = email(n);
  const cached = cache[address];
  if (cached && cached.expiresAt * 1000 > Date.now() + 20 * 60_000) return cached;
  const jar = new Map();
  const client = createServerClient(SUPABASE_URL, KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (list) => list.forEach((c) => (c.value ? jar.set(c.name, c.value) : jar.delete(c.name))) },
  });
  const { data, error } = await client.auth.signInWithPassword({ email: address, password: PASSWORD });
  if (error || !data.session) throw new Error(`sign-in failed for ${address}: ${error?.message ?? "no session"}`);
  await sleep(50); // the cookie adapter writes after the auth event
  if (jar.size === 0) throw new Error(`no session cookie for ${address}`);
  cache[address] = { email: address, accessToken: data.session.access_token, expiresAt: data.session.expires_at, userId: data.user.id, cookies: [...jar] };
  fs.writeFileSync(sessionFile, JSON.stringify(cache));
  await sleep(150);
  return cache[address];
}
const cookieHeader = (s) => s.cookies.map(([n, v]) => `${n}=${v}`).join("; ");
const rpcClient = (s) => createClient(SUPABASE_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${s.accessToken}` } } });

// ---------------------------------------------------------------- HTTP helpers
const samples = []; // { endpoint, ms, ok, status, reason, user, round, at }

async function get(pathname, s, expectText) {
  const started = performance.now();
  const res = await fetch(BASE + pathname, { headers: s ? { cookie: cookieHeader(s) } : {}, redirect: "manual" });
  const body = await res.text();
  const ms = performance.now() - started;
  let reason = null;
  if (res.status !== 200) reason = `HTTP ${res.status}`;
  else if (expectText && !body.includes(expectText)) reason = `missing "${expectText}"`;
  return { ms, ok: !reason, status: res.status, reason, body, vercelId: res.headers.get("x-vercel-id") };
}

let actionIds = {};
async function action(pathname, name, args, s, expectKind) {
  const started = performance.now();
  const res = await fetch(BASE + pathname, {
    method: "POST",
    headers: { "Next-Action": actionIds[name], "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", Origin: BASE, cookie: cookieHeader(s) },
    body: JSON.stringify(args),
    redirect: "manual",
  });
  const body = await res.text();
  const ms = performance.now() - started;
  const outcome = body.match(/^1:(\{.*\})$/m)?.[1] ?? "";
  let reason = null;
  if (res.status !== 200) reason = `HTTP ${res.status}`;
  else if (!outcome.startsWith('{"ok":true')) reason = `not ok: ${outcome.slice(0, 160) || body.slice(0, 160)}`;
  else if (expectKind && !outcome.includes(`"kind":"${expectKind}"`)) reason = `unexpected outcome: ${outcome.slice(0, 160)}`;
  return { ms, ok: !reason, status: res.status, reason };
}

function record(endpoint, result, user, round) {
  samples.push({ endpoint, ms: Math.round(result.ms), ok: result.ok, status: result.status, reason: result.reason, user, round, at: new Date().toISOString() });
  if (!result.ok) log(`ERROR ${endpoint} user ${user} round ${round}: ${result.reason}`);
}

// ---------------------------------------------------------------- setup
const campusDate = (days) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + days * 86_400_000));
const PAIRS = [
  ["basketball", "bric"], ["soccer", "auxiliary_athletics_field"], ["volleyball", "bric"], ["tennis", "tennis_courts"], ["frisbee", "bronco_commons"],
  ["pickleball", "tennis_courts"], ["badminton", "bric"], ["flag_football", "auxiliary_athletics_field"], ["indoor_soccer", "bric"], ["soccer", "bronco_commons"],
];

log(`Base ${BASE}; ${USERS} users × ${ROUNDS} rounds; output ${OUT}`);
const sessions = {};
for (let n = 1; n <= Math.max(USERS, GAMES + 1) + 1; n++) sessions[n] = await session(n);
const observer = sessions[Math.max(USERS, GAMES + 1) + 1];
log(`Sessions ready (${Object.keys(sessions).length} accounts)`);

const games = [];
for (let g = 1; g <= GAMES; g++) {
  const s = sessions[g];
  const db = rpcClient(s);
  const [sport, location] = PAIRS[g - 1];
  const title = `LOAD TEST ${String(g).padStart(2, "0")} - not a real game`;
  const created = await db.rpc("create_game", {
    p_input: {
      title, sport, location, description: "Automated load-test fixture (Stage 13, NFR-02). Not a real game; removed after the test.",
      local_date: campusDate(3 + (g % 4)), local_time: `${16 + (g % 4)}:${g % 2 ? "00" : "30"}`, timezone: "America/Los_Angeles", utc_offset: null,
      skill_level: "all_levels", max_players: 30,
    },
    p_request_id: stableUuid(`${s.email} load game`),
  });
  if (created.error) throw new Error(`create_game for ${s.email}: ${created.error.message}`);
  const id = created.data.id;
  const sent = await db.rpc("send_message", { p_game_id: id, p_body: `load test welcome to game ${g}`, p_request_id: stableUuid(`${s.email} welcome`) });
  if (sent.error) throw new Error(`send_message for ${s.email}: ${sent.error.message}`);
  games.push({ id, title, organizer: g });
}
{
  const joined = await rpcClient(observer).rpc("join_game", { p_game_id: games[0].id });
  if (joined.error) throw new Error(`observer join: ${joined.error.message}`);
}
log(`Setup: ${games.length} games`);

// Server Action ids, from the same JavaScript the browser loads.
for (const [pathname, s] of [[`/games/${games[0].id}`, sessions[GAMES + 1]], [`/games/${games[0].id}/room`, sessions[1]]]) {
  const page = await get(pathname, s);
  const scripts = [...new Set([...page.body.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]))];
  for (const src of scripts) {
    const js = await (await fetch(BASE + src)).text();
    for (const m of js.matchAll(/createServerReference\)\("([0-9a-f]{40,44})",[^)]*?"(\w+)"\)/g)) actionIds[m[2]] = m[1];
  }
}
for (const name of ["joinGameAction", "leaveGameAction", "sendGameMessageAction", "loadLatestMessagesAction"]) {
  if (!actionIds[name]) throw new Error(`Server Action ${name} not found in the deployed JavaScript`);
}
actionIds = Object.fromEntries(["joinGameAction", "leaveGameAction", "sendGameMessageAction", "loadLatestMessagesAction"].map((k) => [k, actionIds[k]]));

// Warm-up and network baseline (not part of the criterion).
const warmup = [];
for (const p of ["/api/health", "/games", `/games/${games[0].id}`, `/games/${games[0].id}/room`, "/my-games", "/sign-in"]) {
  const r = await get(p, p === "/sign-in" ? null : observer);
  warmup.push({ path: p.replace(games[0].id, "[id]"), ms: Math.round(r.ms), status: r.status, vercelId: r.vercelId });
}
const baseline = [];
for (let i = 0; i < 10; i++) baseline.push(Math.round((await get("/api/health")).ms));
log(`Warm-up done; /api/health baseline median ${[...baseline].sort((a, b) => a - b)[5]} ms`);

// ---------------------------------------------------------------- load
async function virtualUser(n) {
  const s = sessions[n];
  for (let round = 1; round <= ROUNDS; round++) {
    let g = games[(n + round) % GAMES];
    if (g.organizer === n) g = games[(n + round + 1) % GAMES];
    record("game-list", await get("/games", s, "LOAD TEST"), n, round);
    await think();
    record("game-details", await get(`/games/${g.id}`, s, g.title), n, round);
    await think();
    record("join", await action(`/games/${g.id}`, "joinGameAction", [g.id], s, "joined"), n, round);
    await think();
    record("game-room", await get(`/games/${g.id}/room`, s, "Message players"), n, round);
    await think();
    record("message-send", await action(`/games/${g.id}/room`, "sendGameMessageAction", [g.id, `load test message from ${n} round ${round}`, randomUUID()], s), n, round);
    for (let poll = 0; poll < 2; poll++) {
      await sleep(1_000);
      record("message-poll", await action(`/games/${g.id}/room`, "loadLatestMessagesAction", [g.id], s), n, round);
    }
    await think();
    record("my-games", await get("/my-games", s, g.title), n, round);
    await think();
    record("leave", await action(`/games/${g.id}`, "leaveGameAction", [g.id], s, "left"), n, round);
    await think();
  }
}

async function pageLoads(stillLoading) {
  const browser = await chromium.launch();
  const host = new URL(BASE).hostname;
  const cookies = observer.cookies.map(([name, value]) => ({ name, value, domain: host, path: "/", secure: BASE.startsWith("https"), sameSite: "Lax" }));
  const pages = [
    { name: "Discover (visitor)", path: "/games", signedIn: false },
    { name: "Sign in (visitor)", path: "/sign-in", signedIn: false },
    { name: "Discover (signed in)", path: "/games", signedIn: true },
    { name: "Game details", path: `/games/${games[0].id}`, signedIn: true },
    { name: "Game room", path: `/games/${games[0].id}/room`, signedIn: true },
    { name: "My Games", path: "/my-games", signedIn: true },
  ];
  const results = [];
  for (let i = 0; i < PAGE_SAMPLES; i++) {
    for (const p of pages) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      if (p.signedIn) await context.addCookies(cookies);
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", THROTTLE);
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      const underLoad = stillLoading();
      let entry = null, error = null;
      try {
        const res = await page.goto(BASE + p.path, { waitUntil: "load", timeout: 30_000 });
        if (!res || res.status() !== 200 || new URL(page.url()).pathname !== p.path) error = `status ${res?.status()} at ${new URL(page.url()).pathname}`;
        entry = await page.evaluate(() => performance.getEntriesByType("navigation")[0].toJSON());
      } catch (e) {
        error = String(e).slice(0, 160);
      }
      results.push({
        page: p.name, sample: i + 1, underLoad, error,
        loadMs: entry ? Math.round(entry.loadEventEnd) : null, domContentLoadedMs: entry ? Math.round(entry.domContentLoadedEventEnd) : null,
        ttfbMs: entry ? Math.round(entry.responseStart) : null, transferBytes: entry?.transferSize ?? null,
      });
      await context.close();
    }
  }
  await browser.close();
  return results;
}

log(`Load: starting ${USERS} users together`);
const loadStarted = new Date();
let running = true;
const pagesPromise = pageLoads(() => running);
await Promise.all(Array.from({ length: USERS }, (_, i) => virtualUser(i + 1)));
running = false;
const loadEnded = new Date();
log(`Load finished in ${Math.round((loadEnded - loadStarted) / 1000)} s; waiting for page loads`);
const pageResults = await pagesPromise;

// ---------------------------------------------------------------- report
const pct = (values, p) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * p) - 1)] : null;
};
const endpoints = ["game-list", "game-details", "my-games", "join", "leave", "game-room", "message-send", "message-poll"];
const perEndpoint = endpoints.map((e) => {
  const all = samples.filter((s) => s.endpoint === e);
  const okMs = all.filter((s) => s.ok).map((s) => s.ms);
  const within = all.filter((s) => s.ok && s.ms <= LIMIT_MS).length;
  return { endpoint: e, count: all.length, errors: all.length - okMs.length, p50: pct(okMs, 0.5), p95: pct(okMs, 0.95), p99: pct(okMs, 0.99), max: okMs.length ? Math.max(...okMs) : null, withinPct: all.length ? (100 * within) / all.length : 0 };
});
const groups = [
  ["Game list", ["game-list"]], ["Game details", ["game-details"]], ["My Games", ["my-games"]], ["Join/leave", ["join", "leave"]], ["Messages (room page, send, poll)", ["game-room", "message-send", "message-poll"]],
].map(([name, eps]) => {
  const all = samples.filter((s) => eps.includes(s.endpoint));
  const within = all.filter((s) => s.ok && s.ms <= LIMIT_MS).length;
  const withinPct = all.length ? (100 * within) / all.length : 0;
  return { name, count: all.length, withinPct, pass: withinPct >= 95 };
});
const pagesSummary = [...new Set(pageResults.map((r) => r.page))].map((name) => {
  const rs = pageResults.filter((r) => r.page === name);
  const loads = rs.filter((r) => !r.error).map((r) => r.loadMs);
  return { page: name, samples: rs.length, underLoad: rs.filter((r) => r.underLoad).length, errors: rs.filter((r) => r.error).length, median: pct(loads, 0.5), max: loads.length ? Math.max(...loads) : null, medianTtfb: pct(rs.filter((r) => !r.error).map((r) => r.ttfbMs), 0.5), pass: rs.every((r) => !r.error && r.loadMs <= PAGE_LIMIT_MS) };
});
const passed = groups.every((g) => g.pass) && pagesSummary.every((p) => p.pass);

const results = {
  baseUrl: BASE, supabaseHost: new URL(SUPABASE_URL).host, users: USERS, rounds: ROUNDS, games: GAMES, loadStarted, loadEnded,
  durationS: Math.round((loadEnded - loadStarted) / 1000), throttle: THROTTLE, warmup, healthBaselineMs: baseline, perEndpoint, groups, pagesSummary, passed,
  samples, pageResults,
};
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));

const md = [
  `Load test against ${BASE} (Supabase ${new URL(SUPABASE_URL).host}), ${loadStarted.toISOString()} – ${loadEnded.toISOString()} (${results.durationS} s): ${USERS} simultaneous users × ${ROUNDS} rounds.`,
  "",
  `Network baseline, GET /api/health (no database), 10 requests: median ${pct(baseline, 0.5)} ms, max ${Math.max(...baseline)} ms. Warm-up (not counted): ${warmup.map((w) => `${w.path} ${w.ms} ms`).join(", ")}. Vercel route: ${warmup[1].vercelId ?? "n/a"}.`,
  "",
  "| Endpoint | Requests | Errors | p50 ms | p95 ms | p99 ms | max ms | ≤ 2 s |",
  "|---|---|---|---|---|---|---|---|",
  ...perEndpoint.map((e) => `| ${e.endpoint} | ${e.count} | ${e.errors} | ${e.p50} | ${e.p95} | ${e.p99} | ${e.max} | ${e.withinPct.toFixed(1)}% |`),
  "",
  "| Criterion group | Requests | ≤ 2 s (errors count as over) | Gate ≥ 95% |",
  "|---|---|---|---|",
  ...groups.map((g) => `| ${g.name} | ${g.count} | ${g.withinPct.toFixed(1)}% | ${g.pass ? "Pass" : "**Fail**"} |`),
  "",
  `Initial page loads, Chromium, empty cache, throttled to 25 Mbit/s down, 3 Mbit/s up, 40 ms minimum latency, to the load event:`,
  "",
  "| Page | Samples (under load) | Errors | median ms | max ms | median TTFB ms | ≤ 3 s |",
  "|---|---|---|---|---|---|---|",
  ...pagesSummary.map((p) => `| ${p.page} | ${p.samples} (${p.underLoad}) | ${p.errors} | ${p.median} | ${p.max} | ${p.medianTtfb} | ${p.pass ? "Pass" : "**Fail**"} |`),
  "",
  `Overall: ${passed ? "PASS" : "FAIL"}`,
].join("\n");
fs.writeFileSync(path.join(OUT, "summary.md"), md);
console.log(`\n${md}\n`);
process.exitCode = passed ? 0 : 1;
