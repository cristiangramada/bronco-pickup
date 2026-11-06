import { z } from "zod";

/**
 * Browser-safe configuration. Only NEXT_PUBLIC_* values belong here; they are inlined into the
 * client bundle, so they must never contain secrets. Each variable is referenced literally so
 * Next.js can inline it.
 */

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ message: "must be a URL, e.g. http://127.0.0.1:54321" }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20, { message: "must be the project's publishable (anon) key" }),
});

export type PublicSupabaseConfig = z.infer<typeof schema>;

export type ConfigResult<T> =
  | { ok: true; value: T }
  | { ok: false; problems: string[] };

export function readPublicSupabaseConfig(
  source: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): ConfigResult<PublicSupabaseConfig> {
  const parsed = schema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  });
  if (parsed.success) return { ok: true, value: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((issue) => {
      const name = String(issue.path[0]);
      const missing = issue.code === "invalid_type";
      return missing
        ? `${name} is not set. Copy .env.example to .env.local and fill it in (see app/README.md).`
        : `${name} ${issue.message}.`;
    }),
  };
}

export function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}
