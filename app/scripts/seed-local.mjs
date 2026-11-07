#!/usr/bin/env node
/**
 * LOCAL-ONLY demo data: four representative accounts and time-relative games (tennis, basketball,
 * soccer, volleyball, badminton and more; open and full; every skill level and atmosphere).
 *
 *   npm run db:seed            (reads LOCAL_SEED_PASSWORD from .env.local)
 *
 * - Refuses to run unless `supabase status` reports a stack on this machine.
 * - Accounts are clearly marked "(local demo)" and use demo-* addresses that exist only in the
 *   local Auth container; local mail goes to the Mailpit test inbox, never to real people.
 * - Games are created through Supabase Auth sessions and the real create_game/join_game RPCs.
 *   Dates are relative to today (campus time). Re-running on the same day is idempotent.
 * - Prints no passwords or keys.
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

function fail(message) {
  console.error(`seed-local: ${message}`);
  process.exit(1);
}

const isLocal = (url) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(new URL(url).hostname);

let status;
try {
  const raw = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  status = JSON.parse(raw.slice(raw.indexOf("{")));
} catch {
  fail("local Supabase is not running. Start Docker Desktop, then `npm run db:start`.");
}
if (!isLocal(status.API_URL) || !isLocal(status.DB_URL)) fail("refusing to seed a non-local target.");

const password = process.env.LOCAL_SEED_PASSWORD ?? "";
if (password.length < 8 || password.length > 72) {
  fail("set LOCAL_SEED_PASSWORD (8–72 characters) in app/.env.local. It is used only for these local demo accounts.");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SECRET_KEY, options).auth.admin;

const ACCOUNTS = [
  { key: "a", email: "demo-organizer-a@cpp.edu", name: "Demo Organizer A (local demo)" },
  { key: "b", email: "demo-student-b@cpp.edu", name: "Demo Student B (local demo)" },
  { key: "c", email: "demo-student-c@cpp.edu", name: "Demo Student C (local demo)" },
  { key: "d", email: "demo-admin-d@cpp.edu", name: "Demo Admin D (local demo)" },
];

async function ensureAccount({ email, name }) {
  const { error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } });
  if (error && !/already/i.test(error.message)) fail(`could not create ${email}: ${error.message}`);
  const client = createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) fail(`could not sign in ${email} (existing account with a different password? run npm run db:reset): ${signIn.error.message}`);
  return client;
}

const clients = {};
for (const account of ACCOUNTS) clients[account.key] = await ensureAccount(account);

const db = new pg.Client({ connectionString: status.DB_URL });
await db.connect();
await db.query("select app_private.set_administrator($1, true)", ["demo-admin-d@cpp.edu"]);
await db.end();

const campusDate = (days) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + days * 86_400_000),
  );

/** Deterministic per fixture and day, so same-day re-runs hit create_game's idempotency. */
function requestId(key) {
  const h = createHash("sha256").update(`bronco-seed:${key}:${campusDate(0)}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const GAMES = [
  { key: "hoops", days: 1, time: "17:30", title: "After-class 5v5 Basketball", sport: "basketball", location: "bric", skill: "all_levels", atmosphere: "casual", max: 10, joiners: ["b"] },
  { key: "tennis", days: 2, time: "16:00", title: "Doubles Tennis", sport: "tennis", location: "tennis_courts", skill: "intermediate", atmosphere: "casual", max: 4, joiners: ["b", "c"] },
  { key: "frisbee", days: 3, time: "12:00", title: "Lunchtime Frisbee", sport: "frisbee", location: "bronco_commons", skill: "beginner", atmosphere: "casual", max: 2, joiners: ["c"] },
  { key: "pickle", days: 6, time: "19:00", title: "Advanced Pickleball", sport: "pickleball", location: "tennis_courts", skill: "advanced", atmosphere: "competitive", max: 8, joiners: [] },
  // Stage 6 discovery fixtures: the five sports named in phase 07, across dates, levels and capacity.
  { key: "tennis-singles", days: 1, time: "08:00", title: "Morning Singles Tennis", sport: "tennis", location: "tennis_courts", skill: "beginner", atmosphere: "casual", max: 2, joiners: ["c"] },
  { key: "hoops-comp", days: 4, time: "20:00", title: "Competitive Half-Court Hoops", sport: "basketball", location: "bric", skill: "advanced", atmosphere: "competitive", max: 6, joiners: ["b", "c"] },
  { key: "soccer", days: 2, time: "18:30", title: "Evening Soccer Scrimmage", sport: "soccer", location: "auxiliary_athletics_field", skill: "intermediate", atmosphere: "competitive", max: 14, joiners: ["b"] },
  { key: "soccer-commons", days: 5, time: "15:00", title: "Friendly Soccer on the Commons", sport: "soccer", location: "bronco_commons", skill: "all_levels", atmosphere: "casual", max: 12, joiners: [] },
  { key: "volleyball", days: 3, time: "19:30", title: "Indoor Volleyball Night", sport: "volleyball", location: "bric", skill: "all_levels", atmosphere: "casual", max: 12, joiners: ["b", "c"] },
  { key: "badminton", days: 2, time: "13:00", title: "Lunch Break Badminton Doubles", sport: "badminton", location: "bronco_commons", skill: "intermediate", atmosphere: "casual", max: 4, joiners: ["b"] },
  { key: "badminton-bric", days: 7, time: "17:00", title: "Badminton Ladder Practice", sport: "badminton", location: "bric", skill: "advanced", atmosphere: "competitive", max: 8, joiners: [] },
];

for (const g of GAMES) {
  const { data, error } = await clients.a.rpc("create_game", {
    p_input: {
      title: g.title,
      sport: g.sport,
      description: "Local demo game created by npm run db:seed. Not a real event.",
      local_date: campusDate(g.days),
      local_time: g.time,
      timezone: "America/Los_Angeles",
      location: g.location,
      skill_level: g.skill,
      atmosphere: g.atmosphere,
      max_players: g.max,
    },
    p_request_id: requestId(g.key),
  });
  if (error) fail(`create_game(${g.key}) failed: ${error.message} ${error.details ?? ""}`);
  for (const who of g.joiners) {
    const joined = await clients[who].rpc("join_game", { p_game_id: data.id });
    if (joined.error && joined.error.message !== "FULL") fail(`join_game(${g.key}, ${who}) failed: ${joined.error.message}`);
  }
  console.log(`  game: ${g.title} — ${campusDate(g.days)} ${g.time} campus time`);
}

console.log("seed-local: done. Accounts (local demo only):");
for (const a of ACCOUNTS) console.log(`  ${a.email}  ${a.key === "d" ? "(administrator)" : ""}`);
console.log("  Password: the LOCAL_SEED_PASSWORD value from app/.env.local.");
