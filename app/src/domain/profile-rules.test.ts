import { describe, expect, it } from "vitest";
import { initialsOf, normalizeBio, parseProfileEdit, readSkillMap, skillFieldName } from "./profile-rules";

const base = { displayName: "Maya Rodriguez", bio: "", sports: [] as string[], skills: {} as Record<string, string> };

describe("parseProfileEdit", () => {
  it("accepts a full profile and keeps one skill per preferred sport, in canonical sport order", () => {
    const result = parseProfileEdit({
      displayName: "  Maya Rodriguez ",
      bio: "  Weekend tennis.\r\nLow-key games.  ",
      sports: ["tennis", "basketball", "tennis"],
      skills: { tennis: "intermediate", basketball: "beginner", soccer: "advanced" },
    });
    expect(result).toEqual({
      ok: true,
      value: {
        displayName: "Maya Rodriguez",
        bio: "Weekend tennis.\nLow-key games.",
        preferredSports: ["basketball", "tennis"],
        // soccer is not a preferred sport, so its level is dropped
        skillLevels: { basketball: "beginner", tennis: "intermediate" },
      },
    });
  });

  it("allows an empty bio and no sports", () => {
    expect(parseProfileEdit(base)).toEqual({ ok: true, value: { displayName: "Maya Rodriguez", bio: "", preferredSports: [], skillLevels: {} } });
  });

  it("rejects a blank or too-long display name", () => {
    const blank = parseProfileEdit({ ...base, displayName: "   " });
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.fieldErrors.displayName).toBeDefined();
    const long = parseProfileEdit({ ...base, displayName: "x".repeat(81) });
    expect(long.ok).toBe(false);
    expect(parseProfileEdit({ ...base, displayName: "x".repeat(80) }).ok).toBe(true);
  });

  it("limits the bio to 500 characters after normalising line breaks", () => {
    expect(parseProfileEdit({ ...base, bio: "x".repeat(500) }).ok).toBe(true);
    const long = parseProfileEdit({ ...base, bio: "x".repeat(501) });
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.fieldErrors.bio?.[0]).toMatch(/500/);
    // 666 characters as submitted (CRLF), but 500 as the student sees and the database stores them (LF).
    const crlf = "ab\r\n".repeat(166) + "ab";
    expect(crlf.length).toBe(666);
    expect(parseProfileEdit({ ...base, bio: crlf }).ok).toBe(true);
  });

  it("rejects unknown sports", () => {
    const result = parseProfileEdit({ ...base, sports: ["tennis", "quidditch"], skills: { tennis: "beginner" } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors.sports).toBeDefined();
  });

  it("requires a valid level for every preferred sport (A08: no 'All levels' on profiles)", () => {
    const result = parseProfileEdit({ ...base, sports: ["tennis", "soccer"], skills: { tennis: "all_levels" } });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors[skillFieldName("tennis")]?.[0]).toBe("Choose your level for Tennis.");
      expect(result.fieldErrors[skillFieldName("soccer")]?.[0]).toBe("Choose your level for Soccer.");
    }
  });
});

describe("helpers", () => {
  it("normalizeBio trims the same whitespace as the database and converts CR/CRLF", () => {
    expect(normalizeBio("\t a\rb\r\nc \n")).toBe("a\nb\nc");
  });

  it("readSkillMap drops unknown keys, values and sports that are not preferred", () => {
    expect(readSkillMap({ tennis: "advanced", soccer: "pro", golf: "beginner", basketball: "beginner" }, ["tennis", "soccer", "golf"])).toEqual({ tennis: "advanced" });
    expect(readSkillMap(null, ["tennis"])).toEqual({});
    expect(readSkillMap(["tennis"], ["tennis"])).toEqual({});
  });

  it("initialsOf uses the first and last word", () => {
    expect(initialsOf("Maya Rodriguez")).toBe("MR");
    expect(initialsOf("maya")).toBe("M");
    expect(initialsOf("Ana María de la Cruz")).toBe("AC");
    expect(initialsOf("   ")).toBe("?");
    expect(initialsOf("Émile Zola")).toBe("ÉZ");
  });
});
