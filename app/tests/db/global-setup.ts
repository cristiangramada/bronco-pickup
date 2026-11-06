import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import type { TestProject } from "vitest/node";

/**
 * Reads connection details from the running local stack (`supabase status`) and refuses to run
 * against anything that is not on this machine, so tests can never touch a hosted project.
 * Teardown deletes only the records created by this run (emails bp-test-<runId>-*@cpp.edu).
 */

declare module "vitest" {
  export interface ProvidedContext {
    apiUrl: string;
    publishableKey: string;
    secretKey: string;
    dbUrl: string;
    runId: string;
    mailpitUrl: string;
  }
}

function isLocal(url: string): boolean {
  const host = new URL(url).hostname;
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
}

/** Teardown only: delete every avatar object in these users' folders (local stack, secret key). */
async function removeAvatarFolders(apiUrl: string, secretKey: string, userIds: string[]): Promise<void> {
  const storage = createClient(apiUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from("avatars");
  for (const id of userIds) {
    const { data } = await storage.list(id, { limit: 100 });
    const names = (data ?? []).map((o) => `${id}/${o.name}`);
    if (names.length > 0) await storage.remove(names);
  }
}

let dbUrl = "";
let runId = "";

export default function setup(project: TestProject) {
  let raw: string;
  try {
    raw = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    throw new Error("Local Supabase is not running. Start Docker Desktop, then run `npm run db:start`.");
  }
  const status = JSON.parse(raw.slice(raw.indexOf("{"))) as Record<string, string>;
  const apiUrl = status.API_URL;
  dbUrl = status.DB_URL;
  if (!apiUrl || !dbUrl || !status.PUBLISHABLE_KEY || !status.SECRET_KEY) {
    throw new Error("`supabase status` did not report API_URL, DB_URL, PUBLISHABLE_KEY and SECRET_KEY.");
  }
  if (!isLocal(apiUrl) || !isLocal(dbUrl)) {
    throw new Error("Refusing to run database tests against a non-local Supabase target.");
  }
  runId = randomBytes(4).toString("hex");
  project.provide("apiUrl", apiUrl);
  project.provide("publishableKey", status.PUBLISHABLE_KEY);
  project.provide("secretKey", status.SECRET_KEY);
  project.provide("dbUrl", dbUrl);
  project.provide("runId", runId);
  const mailpitUrl = status.MAILPIT_URL || status.INBUCKET_URL || "http://127.0.0.1:54324";
  if (!isLocal(mailpitUrl)) throw new Error("Refusing to read a non-local test inbox.");
  project.provide("mailpitUrl", mailpitUrl);

  return async function teardown() {
    if (process.env.KEEP_TEST_DATA === "1") return;
    // Local test inbox: drop this run's emails (best effort).
    await fetch(`${status.MAILPIT_URL || "http://127.0.0.1:54324"}/api/v1/search?query=${encodeURIComponent(`to:bp-test-${runId}-`)}`, {
      method: "DELETE",
    }).catch(() => undefined);
    const client = new pg.Client({ connectionString: dbUrl });
    await client.connect();
    try {
      const pattern = `bp-test-${runId}-%`;
      // Avatar objects first, through the Storage API (Storage refuses direct SQL deletes).
      const { rows: owners } = await client.query<{ id: string }>("select id from auth.users where email like $1", [pattern]);
      await removeAvatarFolders(apiUrl, status.SECRET_KEY, owners.map((o) => o.id));
      await client.query("begin");
      const users = "select id from auth.users where email like $1";
      const games = `select id from public.games where organizer_id in (${users})`;
      await client.query(`delete from public.reports where reporter_id in (${users}) or game_id in (${games})`, [pattern]);
      await client.query(`delete from public.messages where author_id in (${users}) or game_id in (${games})`, [pattern]);
      await client.query(`delete from public.games where organizer_id in (${users})`, [pattern]);
      await client.query(`delete from auth.users where email like $1`, [pattern]);
      await client.query("commit");
    } catch (err) {
      await client.query("rollback");
      throw err;
    } finally {
      await client.end();
    }
  };
}
