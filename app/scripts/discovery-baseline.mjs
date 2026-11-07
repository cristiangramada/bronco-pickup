#!/usr/bin/env node
/**
 * LOCAL-ONLY discovery performance baseline (Stage 6, phase 07: "inspect query plans/index use with
 * representative data and record an initial performance baseline").
 *
 *   node scripts/discovery-baseline.mjs [games=3000]
 *
 * 1. Creates temporary confirmed users bp-perf-<run>-*@cpp.edu (Auth admin API, local stack only).
 * 2. Inserts representative games as the database owner: future, past and removed, every A07
 *    sport/location pair, varied skill/atmosphere/capacity, and memberships so some are full.
 * 3. Times list_games through the real API (PostgREST) as a visitor and as a signed-in student.
 * 4. Prints the actual plans of list_games' statements (auto_explain, superuser, local only).
 * 5. Deletes everything it created. Prints no keys or passwords.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const fail = (m) => {
  console.error(`discovery-baseline: ${m}`);
  process.exit(1);
};
const isLocal = (url) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(new URL(url).hostname);

let status;
try {
  const raw = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  status = JSON.parse(raw.slice(raw.indexOf("{")));
} catch {
  fail("local Supabase is not running. Start Docker Desktop, then `npm run db:start`.");
}
if (!isLocal(status.API_URL) || !isLocal(status.DB_URL)) fail("refusing to run against a non-local target.");

const N = Number(process.argv[2] ?? 3000);
const run = randomBytes(3).toString("hex");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(status.API_URL, status.SECRET_KEY, opts).auth.admin;
const password = `pw-${randomBytes(12).toString("base64url")}`;

const users = [];
for (let i = 0; i < 21; i++) {
  const email = `bp-perf-${run}-${i}@cpp.edu`;
  const { data, error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: `Perf ${i}` } });
  if (error) fail(`createUser: ${error.message}`);
  users.push({ id: data.user.id, email });
}

const owner = new pg.Client({ connectionString: status.DB_URL });
await owner.connect();

async function cleanup() {
  await owner.query("delete from public.games where organizer_id = any($1::uuid[])", [users.map((u) => u.id)]);
  for (const u of users) await admin.deleteUser(u.id);
}

try {
  console.log(`Seeding ${N} games (plus ${Math.round(N / 3)} past and ${Math.round(N / 20)} removed)…`);
  await owner.query("begin");
  // Future games over the next 60 days, organizer = user 0; every A07 pair in rotation.
  await owner.query(
    `with pairs as (select row_number() over (order by location_id, sport_id) - 1 as k, location_id, sport_id from public.location_sports),
          np as (select count(*) as n from pairs)
     insert into public.games (organizer_id, title, sport_id, description, starts_at, location_id, skill_level, atmosphere, max_players,
                               create_request_id, create_request_hash)
     select $1, 'Perf ' || s.name || ' game ' || i, p.sport_id, 'Performance baseline fixture.',
            date_trunc('minute', now()) + interval '2 hours' + (i * (interval '60 days' / $2)),
            p.location_id,
            (array['beginner','intermediate','advanced','all_levels'])[1 + i % 4],
            (array['casual','competitive'])[1 + i % 2],
            2 + (i % 15), gen_random_uuid(), 'perf'
       from generate_series(0, $2 - 1) i
       cross join np
       join pairs p on p.k = i % np.n
       join public.sports s on s.id = p.sport_id`,
    [users[0].id, N],
  );
  await owner.query("insert into public.participations (game_id, user_id) select id, organizer_id from public.games where organizer_id = $1", [users[0].id]);
  // Extra players: up to max_players - 1 more per game, so about a third end up full.
  await owner.query(
    `insert into public.participations (game_id, user_id)
     select g.id, u.id
       from public.games g
       cross join lateral (select id, row_number() over () as r from unnest($2::uuid[]) as id) u
      where g.organizer_id = $1 and u.r <= least(g.max_players - 1, (abs(hashtext(g.id::text)) % g.max_players))`,
    [users[0].id, users.slice(1).map((u) => u.id)],
  );
  await owner.query("commit");
  // Past and removed games (excluded by discovery, but present in the table like in real use).
  await owner.query(
    `update public.games set starts_at = now() - interval '1 day' * (1 + (abs(hashtext(id::text)) % 90))
      where id in (select id from public.games where organizer_id = $1 order by id limit $2)`,
    [users[0].id, Math.round(N / 3)],
  );
  await owner.query(
    `update public.games set status = 'removed', removed_at = now(), removed_by = $1
      where id in (select id from public.games where organizer_id = $1 and starts_at > now() order by id desc limit $2)`,
    [users[0].id, Math.round(N / 20)],
  );
  await owner.query("analyze public.games; analyze public.participations");
  const { rows: counts } = await owner.query(
    `select count(*) filter (where status = 'active' and starts_at > now()) as upcoming,
            count(*) filter (where starts_at <= now()) as past, count(*) filter (where status = 'removed') as removed,
            (select count(*) from public.participations) as memberships
       from public.games`,
  );
  console.log("Table contents:", counts[0]);

  const visitor = createClient(status.API_URL, status.PUBLISHABLE_KEY, opts);
  const student = createClient(status.API_URL, status.PUBLISHABLE_KEY, opts);
  const { error: signInError } = await student.auth.signInWithPassword({ email: users[5].email, password });
  if (signInError) fail(`sign-in: ${signInError.message}`);

  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(Date.now() + 86_400_000));
  const scenarios = [
    ["first page, no filters", {}],
    ["open spots only", { p_open_only: true }],
    ["sport + date", { p_sport: "basketball", p_date: tomorrow }],
    ["search 'perf soccer'", { p_query: "perf soccer" }],
    ["all six filters", { p_sport: "badminton", p_location: "bric", p_skill: "intermediate", p_atmosphere: "casual", p_date: tomorrow, p_open_only: true }],
    ["max page (50)", { p_limit: 50 }],
  ];

  const pct = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil((p / 100) * xs.length) - 1)];
  console.log("\nlist_games latency through the API (30 runs each, ms):");
  for (const [who, client] of [["visitor", visitor], ["student", student]]) {
    for (const [name, args] of scenarios) {
      const times = [];
      let total = 0;
      for (let i = 0; i < 30; i++) {
        const t0 = performance.now();
        const { data, error } = await client.rpc("list_games", args);
        times.push(performance.now() - t0);
        if (error) fail(`${name}: ${error.message}`);
        total = data.total;
      }
      console.log(`  ${who.padEnd(8)} ${name.padEnd(24)} matches=${String(total).padStart(5)}  p50=${pct(times, 50).toFixed(1).padStart(6)}  p95=${pct(times, 95).toFixed(1).padStart(6)}`);
    }
  }
  // Deep keyset page: follow next cursors 10 pages in.
  {
    let after = null;
    const times = [];
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      const { data, error } = await visitor.rpc("list_games", after ? { p_cursor_starts_at: after.s, p_cursor_id: after.id } : {});
      times.push(performance.now() - t0);
      if (error) fail(error.message);
      const last = data.items.at(-1);
      after = { s: last.starts_at, id: last.id };
    }
    console.log(`  visitor  pages 1–10 (keyset)       p50=${pct(times, 50).toFixed(1).padStart(6)}  p95=${pct(times, 95).toFixed(1).padStart(6)}`);
  }

  // Plans of the statements inside list_games, as the anon role, via auto_explain (local superuser).
  const superUrl = new URL(status.DB_URL);
  superUrl.username = "supabase_admin";
  const su = new pg.Client({ connectionString: superUrl.toString() });
  await su.connect();
  const notices = [];
  su.on("notice", (n) => notices.push(n.message));
  await su.query("load 'auto_explain'");
  await su.query("set auto_explain.log_min_duration = 0");
  await su.query("set auto_explain.log_nested_statements = on");
  await su.query("set auto_explain.log_analyze = on");
  await su.query("set auto_explain.log_buffers = on");
  await su.query("set auto_explain.log_level = notice");
  await su.query("set client_min_messages = notice");
  for (const [name, sql] of [
    ["no filters", "select public.list_games()"],
    ["sport + open + date", `select public.list_games(p_sport => 'basketball', p_open_only => true, p_date => '${tomorrow}')`],
    ["search", "select public.list_games(p_query => 'perf soccer')"],
  ]) {
    notices.length = 0;
    await su.query("begin; set local role anon");
    await su.query(sql);
    await su.query("commit");
    const plan = notices.find((n) => n.includes("with matches as materialized"));
    console.log(`\n=== Plan: ${name} ===`);
    console.log(plan ? plan.slice(plan.indexOf("\n", plan.indexOf("Query Text")) === -1 ? 0 : plan.search(/\n[A-Z]/) + 1) : "(plan not captured)");
  }
  await su.end();
} finally {
  await cleanup().catch((e) => console.error("cleanup failed:", e.message));
  await owner.end();
}
console.log("\ndiscovery-baseline: done; temporary users and games removed.");
