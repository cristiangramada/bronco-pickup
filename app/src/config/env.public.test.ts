import { describe, expect, it } from "vitest";
import { readPublicSupabaseConfig } from "./env.public";

describe("readPublicSupabaseConfig", () => {
  it("reports helpful problems when unset", () => {
    const res = readPublicSupabaseConfig({});
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.problems).toHaveLength(2);
      expect(res.problems[0]).toContain("NEXT_PUBLIC_SUPABASE_URL is not set");
      expect(res.problems[0]).toContain(".env.example");
    }
  });

  it("treats empty strings as unset", () => {
    const res = readPublicSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" });
    expect(res.ok).toBe(false);
  });

  it("rejects a malformed URL", () => {
    const res = readPublicSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "not a url",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_xxxxxxxxxxxxxxxxxxxx",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problems.join(" ")).toContain("must be a URL");
  });

  it("accepts valid values", () => {
    const res = readPublicSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_xxxxxxxxxxxxxxxxxxxx",
    });
    expect(res.ok).toBe(true);
  });
});
