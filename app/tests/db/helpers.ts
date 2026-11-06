import { randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import { inject } from "vitest";
import type { GameInput } from "@/application/ports";
import { createDataClient, type DataClient } from "@/data/client";
import type { Database } from "@/data/database.types";

/**
 * Test identities and privileged setup, kept apart:
 *  - ASSERTIONS use `anon()` or a student's own signed-in client (real Supabase Auth sessions,
 *    publishable key) — exactly what the app will use.
 *  - SETUP uses `privileged` helpers only: the Auth admin API (secret key) to create confirmed test
 *    users, and a direct PostgreSQL connection for fixtures that ordinary roles cannot create
 *    (administrator role, time travel, removal) and for reading committed rows.
 */

export const env = {
  apiUrl: inject("apiUrl"),
  publishableKey: inject("publishableKey"),
  secretKey: inject("secretKey"),
  dbUrl: inject("dbUrl"),
  runId: inject("runId"),
};

const config = { NEXT_PUBLIC_SUPABASE_URL: env.apiUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.publishableKey };

/** Signed-out visitor using the publishable key. */
export function anon(): DataClient {
  return createDataClient(config);
}

function freshAuthClient(): SupabaseClient<Database> {
  return createClient<Database>(env.apiUrl, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function testEmail(label: string): string {
  return `bp-test-${env.runId}-${label}@cpp.edu`.toLowerCase();
}

export function testPassword(): string {
  return randomBytes(18).toString("base64url");
}

export interface Student {
  id: string;
  email: string;
  password: string;
  /** Signed in through Supabase Auth with the student's own password. */
  db: SupabaseClient<Database>;
  accessToken: string;
}

let adminClient: SupabaseClient<Database> | null = null;
function authAdmin() {
  adminClient ??= createClient<Database>(env.apiUrl, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient.auth.admin;
}

export const privileged = {
  /** Create a test auth user (confirmed by default) through the Auth admin API. */
  async createUser(label: string, opts: { confirmed?: boolean; displayName?: string; metadata?: Record<string, unknown> } = {}) {
    const email = testEmail(label);
    const password = testPassword();
    const { data, error } = await authAdmin().createUser({
      email,
      password,
      email_confirm: opts.confirmed ?? true,
      user_metadata: { display_name: opts.displayName ?? `Test ${label}`, ...opts.metadata },
    });
    if (error || !data.user) throw new Error(`createUser(${label}) failed: ${error?.message}`);
    return { id: data.user.id, email, password };
  },

  authAdmin,

  pool: new pg.Pool({ connectionString: env.dbUrl, max: 30 }),

  async query<T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) {
    return privileged.pool.query<T>(sql, params);
  },

  async makeAdministrator(email: string) {
    await privileged.query("select app_private.set_administrator($1, true)", [email]);
  },

  /** Move a game's start time relative to database now() (fixtures for started games). */
  async shiftGameStart(gameId: string, interval: string) {
    await privileged.query("update public.games set starts_at = now() + $2::interval where id = $1", [gameId, interval]);
  },

  async removeGame(gameId: string, byUserId: string) {
    await privileged.query(
      "update public.games set status = 'removed', removed_at = now(), removed_by = $2 where id = $1",
      [gameId, byUserId],
    );
  },

  async participantCount(gameId: string): Promise<number> {
    const { rows } = await privileged.query<{ n: string }>("select count(*) as n from public.participations where game_id = $1", [gameId]);
    return Number(rows[0].n);
  },
};

export async function signIn(email: string, password: string): Promise<{ db: SupabaseClient<Database>; accessToken: string }> {
  const db = freshAuthClient();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`signIn(${email}) failed: ${error?.message}`);
  return { db, accessToken: data.session.access_token };
}

/** A confirmed, eligible student with a real signed-in session. */
export async function createStudent(label: string, opts: { displayName?: string } = {}): Promise<Student> {
  const user = await privileged.createUser(label, { displayName: opts.displayName });
  const session = await signIn(user.email, user.password);
  return { ...user, ...session };
}

/** Campus date (YYYY-MM-DD) `days` from now, so fixtures are always relative to the current time. */
export function campusDate(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function gameInput(overrides: Partial<GameInput> = {}): GameInput {
  return {
    title: "Test pickup game",
    sport: "basketball",
    description: "Integration test fixture. Not a real game.",
    localDate: campusDate(3),
    localTime: "18:00",
    location: "bric",
    skillLevel: "all_levels",
    atmosphere: "casual",
    maxPlayers: 10,
    ...overrides,
  };
}

/** Raw wire payload for create_game/update_game when a test needs malformed input. */
export function rawPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "Test pickup game",
    sport: "basketball",
    description: "Integration test fixture. Not a real game.",
    local_date: campusDate(3),
    local_time: "18:00",
    timezone: "America/Los_Angeles",
    location: "bric",
    skill_level: "all_levels",
    atmosphere: "casual",
    max_players: 10,
    ...overrides,
  };
}

export const newRequestId = () => randomUUID();

/** Supabase RPC error → its contract code (message) for concise assertions. */
export function codeOf(error: { code?: string; message?: string } | null): string | null {
  if (!error) return null;
  return error.code === "P0001" ? (error.message ?? null) : (error.code ?? null);
}
