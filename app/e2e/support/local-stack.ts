import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

/**
 * Local Supabase access for browser tests: the Auth admin API creates confirmed test users, a
 * direct database connection prepares fixtures (administrator role, revoked sessions), and Mailpit
 * is the local test inbox. Refuses to run against anything that is not on this machine.
 * Test accounts are named bp-e2e-<run>-<label>@cpp.edu and removed by global teardown.
 */

interface Status {
  API_URL: string;
  DB_URL: string;
  SECRET_KEY: string;
  PUBLISHABLE_KEY: string;
  MAILPIT_URL?: string;
}

function isLocal(url: string): boolean {
  const host = new URL(url).hostname;
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
}

let cached: Status | null = null;
export function stack(): Status {
  if (cached) return cached;
  const raw = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const status = JSON.parse(raw.slice(raw.indexOf("{"))) as Status;
  status.MAILPIT_URL ||= "http://127.0.0.1:54324";
  if (![status.API_URL, status.DB_URL, status.MAILPIT_URL].every(isLocal)) throw new Error("Refusing to run e2e auth tests against a non-local stack.");
  cached = status;
  return status;
}

/** Stable per test run (set by global setup, inherited by workers). */
export function runId(): string {
  return (process.env.BP_E2E_RUN ||= randomBytes(3).toString("hex"));
}

export function e2eEmail(label: string): string {
  return `bp-e2e-${runId()}-${label}-${randomBytes(2).toString("hex")}@cpp.edu`.toLowerCase();
}

export function e2ePassword(): string {
  return `pw-${randomBytes(12).toString("base64url")}`;
}

function admin() {
  const s = stack();
  return createClient(s.API_URL, s.SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
}

export async function createConfirmedUser(label: string, displayName = `E2E ${label}`) {
  const email = e2eEmail(label);
  const password = e2ePassword();
  const { data, error } = await admin().createUser({ email, password, email_confirm: true, user_metadata: { display_name: displayName } });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  return { id: data.user.id, email, password, displayName };
}

/**
 * A student's own Supabase session (publishable key + their password), for fixtures that must go
 * through the real RPCs (create_game, join_game) rather than direct SQL.
 */
export async function studentClient(user: { email: string; password: string }) {
  const s = stack();
  const client = createClient(s.API_URL, s.PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`signIn failed: ${error.message}`);
  return client;
}

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  const client = new pg.Client({ connectionString: stack().DB_URL });
  await client.connect();
  try {
    return (await client.query<T>(text, params)).rows;
  } finally {
    await client.end();
  }
}

export async function userCount(email: string): Promise<number> {
  const rows = await sql<{ n: string }>("select count(*) as n from auth.users where lower(email) = lower($1)", [email]);
  return Number(rows[0].n);
}

/** Newest email to `email` matching `subject`; returns the first link in it. */
export async function emailLink(email: string, subject: RegExp): Promise<URL> {
  const base = stack().MAILPIT_URL!;
  for (let attempt = 0; attempt < 60; attempt++) {
    const list = (await (await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()) as {
      messages: { ID: string; Subject: string }[];
    };
    const match = list.messages.find((m) => subject.test(m.Subject));
    if (match) {
      const msg = (await (await fetch(`${base}/api/v1/message/${match.ID}`)).json()) as { HTML: string };
      const href = /href="([^"]+)"/.exec(msg.HTML)?.[1];
      if (!href) throw new Error("email has no link");
      return new URL(href.replaceAll("&amp;", "&"));
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no email matching ${subject} for ${email}`);
}

/** Avatar objects must be deleted through the Storage API (Storage refuses direct SQL deletes). */
async function deleteAvatarObjects(pattern: string): Promise<void> {
  const s = stack();
  const owners = await sql<{ id: string }>("select id from auth.users where email like $1", [pattern]);
  const storage = createClient(s.API_URL, s.SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from("avatars");
  for (const { id } of owners) {
    const { data } = await storage.list(id, { limit: 100 });
    const names = (data ?? []).map((o) => `${id}/${o.name}`);
    if (names.length > 0) await storage.remove(names);
  }
}

export async function deleteRunData(run: string): Promise<void> {
  const pattern = `bp-e2e-${run}-%`;
  await deleteAvatarObjects(pattern);
  // Reports first: they reference users, games and messages with "on delete restrict".
  await sql(
    `with u as (select id from auth.users where email like $1),
          g as (select id from public.games where organizer_id in (select id from u)),
          m as (select id from public.messages where author_id in (select id from u) or game_id in (select id from g))
     delete from public.reports
      where reporter_id in (select id from u) or resolved_by in (select id from u)
         or game_id in (select id from g) or message_id in (select id from m)`,
    [pattern],
  );
  await sql(
    `with u as (select id from auth.users where email like $1),
          g as (select id from public.games where organizer_id in (select id from u))
     delete from public.messages
      where author_id in (select id from u) or game_id in (select id from g)`,
    [pattern],
  );
  await sql(
    `with u as (select id from auth.users where email like $1)
     delete from public.games where organizer_id in (select id from u)`,
    [pattern],
  );
  await sql("delete from auth.users where email like $1", [pattern]);
  await fetch(`${stack().MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:bp-e2e-${run}-`)}`, { method: "DELETE" }).catch(() => undefined);
}
