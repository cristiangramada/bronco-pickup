import { describe, expect, it } from "vitest";
import {
  decodeCursor,
  discoveryHref,
  EMPTY_FILTERS,
  encodeCursor,
  filtersFingerprint,
  filtersToSearchParams,
  hasActiveFilters,
  normalizeSearch,
  panelFilterCount,
  parseDiscoveryParams,
  searchTerms,
  skillFilterMatches,
  type DiscoveryFilters,
} from "./discovery-rules";
import { SKILL_LEVELS } from "./vocabulary";

const ID = "0b7f2a8e-4c1d-4e5f-9a6b-1c2d3e4f5a6b";

describe("normalizeSearch / searchTerms", () => {
  it("collapses whitespace runs (tabs, newlines, NBSP) and trims, keeping case for display", () => {
    expect(normalizeSearch("  Sunset\t\tDoubles \n Tennis  ")).toBe("Sunset Doubles Tennis");
    expect(normalizeSearch("   ")).toBe("");
  });

  it("matches on distinct lower-case words", () => {
    expect(searchTerms(" Tennis  COURTS tennis ")).toEqual(["tennis", "courts"]);
    expect(searchTerms("")).toEqual([]);
    expect(searchTerms("50%_off \\x")).toEqual(["50%_off", "\\x"]);
  });
});

describe("skillFilterMatches (A08 All levels rule)", () => {
  const levels = SKILL_LEVELS.map((s) => s.id);

  it("no filter matches every game", () => {
    for (const g of levels) expect(skillFilterMatches(null, g)).toBe(true);
  });

  it("a specific level matches that level and all-levels games only", () => {
    expect(skillFilterMatches("beginner", "beginner")).toBe(true);
    expect(skillFilterMatches("beginner", "all_levels")).toBe(true);
    expect(skillFilterMatches("beginner", "intermediate")).toBe(false);
    expect(skillFilterMatches("advanced", "beginner")).toBe(false);
    expect(skillFilterMatches("intermediate", "all_levels")).toBe(true);
  });

  it("All levels matches only games marked All levels", () => {
    expect(skillFilterMatches("all_levels", "all_levels")).toBe(true);
    for (const g of ["beginner", "intermediate", "advanced"] as const) expect(skillFilterMatches("all_levels", g)).toBe(false);
  });
});

describe("parseDiscoveryParams", () => {
  it("reads every filter", () => {
    const parsed = parseDiscoveryParams({
      q: "  evening   soccer ",
      sport: "soccer",
      date: "2026-11-08",
      location: "bronco_commons",
      skill: "all_levels",
      atmosphere: "competitive",
      availability: "open",
      cursor: "abc",
    });
    expect(parsed.invalid).toEqual([]);
    expect(parsed.cursor).toBe("abc");
    expect(parsed.filters).toEqual({
      q: "evening soccer",
      sport: "soccer",
      date: "2026-11-08",
      location: "bronco_commons",
      skill: "all_levels",
      atmosphere: "competitive",
      availability: "open",
    });
  });

  it("treats a missing or empty value as no filter (plain GET form)", () => {
    const parsed = parseDiscoveryParams({ q: "", sport: "", date: "", location: "", skill: "", atmosphere: "", availability: "all" });
    expect(parsed.filters).toEqual(EMPTY_FILTERS);
    expect(parsed.invalid).toEqual([]);
    expect(parseDiscoveryParams({}).filters).toEqual(EMPTY_FILTERS);
  });

  it("refuses unknown values instead of guessing, and names them", () => {
    const parsed = parseDiscoveryParams({
      sport: "Tennis",
      date: "2026-02-30",
      location: "kellogg",
      skill: "pro",
      atmosphere: "chill",
      availability: "some",
    });
    expect(parsed.filters).toEqual(EMPTY_FILTERS);
    expect(parsed.invalid).toEqual(["sport", "date", "location", "skill", "atmosphere", "availability"]);
  });

  it("refuses repeated parameters, bad date formats and over-long searches", () => {
    expect(parseDiscoveryParams({ sport: ["tennis", "soccer"] }).invalid).toEqual(["sport"]);
    for (const date of ["2026-1-08", "20261108", "0999-01-01", "2026-11-08T00:00", "tomorrow"]) {
      expect(parseDiscoveryParams({ date }).invalid).toEqual(["date"]);
    }
    expect(parseDiscoveryParams({ q: "x".repeat(100) }).filters.q).toHaveLength(100);
    expect(parseDiscoveryParams({ q: "x".repeat(101) }).invalid).toEqual(["q"]);
    // Whitespace doesn't count against the limit once collapsed.
    expect(parseDiscoveryParams({ q: `  ${"x".repeat(100)}   ` }).invalid).toEqual([]);
    expect(parseDiscoveryParams({ q: "a b c d e f g h i j" }).invalid).toEqual([]);
    expect(parseDiscoveryParams({ q: "a b c d e f g h i j k" }).invalid).toEqual(["q"]);
  });

  it("drops an absurdly long cursor", () => {
    expect(parseDiscoveryParams({ cursor: "x".repeat(301) }).cursor).toBeNull();
  });
});

describe("URL state", () => {
  const filters: DiscoveryFilters = { ...EMPTY_FILTERS, q: " pickup  hoops ", sport: "basketball", availability: "open" };

  it("writes a canonical, minimal query string", () => {
    expect(filtersToSearchParams(filters).toString()).toBe("q=pickup+hoops&sport=basketball&availability=open");
    expect(discoveryHref(EMPTY_FILTERS)).toBe("/games");
    expect(discoveryHref(filters, "c1")).toBe("/games?q=pickup+hoops&sport=basketball&availability=open&cursor=c1");
  });

  it("round-trips through parseDiscoveryParams", () => {
    const full: DiscoveryFilters = { q: "a & b=c", sport: "tennis", date: "2027-03-14", location: "tennis_courts", skill: "beginner", atmosphere: "casual", availability: "open" };
    const params = Object.fromEntries(filtersToSearchParams(full));
    expect(parseDiscoveryParams(params).filters).toEqual(full);
  });

  it("knows which filters are active", () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: "   " })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, availability: "open" })).toBe(true);
    expect(panelFilterCount({ ...EMPTY_FILTERS, q: "x" })).toBe(0);
    expect(panelFilterCount({ ...EMPTY_FILTERS, sport: "tennis", date: "2027-01-01", availability: "open" })).toBe(3);
  });
});

describe("cursors", () => {
  const fp = filtersFingerprint(EMPTY_FILTERS);

  it("round-trips the exact database timestamp text", () => {
    const cursor = { direction: "next" as const, startsAt: "2026-11-08T01:30:00.123456+00:00", id: ID, fingerprint: fp };
    const text = encodeCursor(cursor);
    expect(text).toMatch(/^v1\.n\.[A-Za-z0-9_-]+\./);
    expect(decodeCursor(text)).toEqual(cursor);
    expect(decodeCursor(encodeCursor({ ...cursor, direction: "prev" }))?.direction).toBe("prev");
  });

  it("rejects anything malformed", () => {
    const good = encodeCursor({ direction: "next", startsAt: "2026-11-08T01:30:00+00:00", id: ID, fingerprint: fp });
    const parts = good.split(".");
    const bad = [
      "",
      "garbage",
      ["v2", ...parts.slice(1)].join("."),
      [parts[0], "x", ...parts.slice(2)].join("."),
      [...parts.slice(0, 2), "!!!", ...parts.slice(3)].join("."),
      [...parts.slice(0, 2), btoa("not a date").replace(/=+$/, ""), ...parts.slice(3)].join("."),
      [...parts.slice(0, 2), btoa("2026-11-08'; drop table games;--").replace(/=+$/, ""), ...parts.slice(3)].join("."),
      [...parts.slice(0, 3), "not-a-uuid", parts[4]].join("."),
      [...parts.slice(0, 4), "XYZ"].join("."),
      `${good}.extra`,
    ];
    for (const text of bad) expect(decodeCursor(text), text).toBeNull();
  });

  it("fingerprints the query identity, ignoring search case and spacing", () => {
    expect(filtersFingerprint({ ...EMPTY_FILTERS, q: "Tennis" })).toBe(filtersFingerprint({ ...EMPTY_FILTERS, q: " tennis " }));
    expect(filtersFingerprint({ ...EMPTY_FILTERS, q: "tennis" })).not.toBe(fp);
    expect(filtersFingerprint({ ...EMPTY_FILTERS, availability: "open" })).not.toBe(fp);
    expect(fp).toMatch(/^[0-9a-f]{8}$/);
  });
});
