import "server-only";
import { z } from "zod";
import type { ConfigResult } from "./env.public";

/**
 * Server-only configuration. The "server-only" import makes any client-component import a build
 * error, so the secret key can never reach the browser bundle.
 *
 * SUPABASE_SECRET_KEY is reserved for test setup and controlled administrative scripts. Ordinary
 * student requests must use the user's own session (RLS), never this key.
 */

const schema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20),
});

export function readServerSecretConfig(): ConfigResult<z.infer<typeof schema>> {
  const parsed = schema.safeParse({ SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined });
  if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, problems: ["SUPABASE_SECRET_KEY is not set (only needed for test/setup scripts)."] };
}
