import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import process from "node:process";
import { createClient } from "@supabase/supabase-js";

const baseUrl = process.env.BP_LOAD_BASE_URL;
const supabaseUrl = process.env.BP_LOAD_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.BP_LOAD_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const gameId = process.env.BP_LOAD_GAME_ID;
const accountsFile = process.env.BP_LOAD_ACCOUNTS_FILE;
const users = accountsFile ? JSON.parse(await fs.readFile(accountsFile, "utf8")) : null;

if (!baseUrl || !supabaseUrl || !publishableKey || !gameId || !Array.isArray(users) || users.length < 25) {
  throw new Error(
    "Set BP_LOAD_BASE_URL, BP_LOAD_SUPABASE_URL, BP_LOAD_PUBLISHABLE_KEY, BP_LOAD_GAME_ID and BP_LOAD_ACCOUNTS_FILE with at least 25 {email,password} accounts.",
  );
}

const clients = [];
for (const account of users.slice(0, 25)) {
  const client = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error) throw new Error(`sign-in failed for ${account.email}: ${error.message}`);
  clients.push(client);
}

const observations = new Map();
async function timed(name, operation) {
  const started = performance.now();
  try {
    const result = await operation();
    if (result?.error) throw new Error(result.error.message);
    const duration = performance.now() - started;
    const values = observations.get(name) ?? [];
    values.push(duration);
    observations.set(name, values);
    return result;
  } catch (error) {
    const duration = performance.now() - started;
    const values = observations.get(`${name} errors`) ?? [];
    values.push(duration);
    observations.set(`${name} errors`, values);
    throw error;
  }
}

const requests = clients.map(async (client, index) => {
  await Promise.all([
    timed("game-list", () => client.rpc("list_games", { p_limit: 20, p_open_only: false })),
    timed("game-details", () => client.rpc("get_game", { p_game_id: gameId })),
    timed("my-games", () => client.rpc("list_my_games", { p_view: "upcoming", p_limit: 20 })),
  ]);
  await timed("join", () => client.rpc("join_game", { p_game_id: gameId }));
  await timed("message-send", () => client.rpc("send_message", { p_game_id: gameId, p_body: `acceptance-load-${index}-${randomUUID()}`, p_request_id: randomUUID() }));
  await timed("message-list", () => client.rpc("list_game_messages", { p_game_id: gameId, p_limit: 30 }));
  await timed("leave", () => client.rpc("leave_game", { p_game_id: gameId }));
});

const pageLoads = await Promise.all(["/games", "/sign-in"].map(async (path) => {
  const started = performance.now();
  const response = await fetch(new URL(path, baseUrl));
  const duration = performance.now() - started;
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return { path, duration };
}));
await Promise.all(requests);

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

console.log(JSON.stringify({
  baseUrl,
  users: clients.length,
  gameId,
  pageLoads: pageLoads.map(({ path, duration }) => ({ path, ms: Math.round(duration) })),
  requests: Object.fromEntries([...observations].map(([name, values]) => [name, {
    count: values.length,
    p50Ms: Math.round(percentile(values, 0.5)),
    p95Ms: Math.round(percentile(values, 0.95)),
    maxMs: Math.round(Math.max(...values)),
  }])),
}, null, 2));

for (const [name, values] of observations) {
  if (name.endsWith(" errors") || percentile(values, 0.95) > 2_000) process.exitCode = 1;
}
if (pageLoads.some(({ duration }) => duration > 3_000)) process.exitCode = 1;
