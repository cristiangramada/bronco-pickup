import { describe, expect, it } from "vitest";
import { filtersFingerprint, EMPTY_FILTERS } from "./discovery-rules";
import { myGamesFingerprint, myGamesHref, parseMyGamesParams } from "./my-games-rules";

describe("parseMyGamesParams", () => {
  it("defaults to Upcoming with no cursor", () => {
    expect(parseMyGamesParams({})).toEqual({ view: "upcoming", cursor: null, invalidView: false });
    expect(parseMyGamesParams({ view: "" })).toEqual({ view: "upcoming", cursor: null, invalidView: false });
  });

  it("reads the Hosting view and a cursor", () => {
    expect(parseMyGamesParams({ view: "hosting", cursor: "v1.n.abc" })).toEqual({ view: "hosting", cursor: "v1.n.abc", invalidView: false });
    expect(parseMyGamesParams({ view: "upcoming" })).toMatchObject({ view: "upcoming", invalidView: false });
  });

  it("refuses unknown or repeated views (shows Upcoming and says so) and drops odd cursors", () => {
    expect(parseMyGamesParams({ view: "everyone" })).toMatchObject({ view: "upcoming", invalidView: true });
    expect(parseMyGamesParams({ view: ["hosting", "upcoming"] })).toMatchObject({ view: "upcoming", invalidView: true });
    expect(parseMyGamesParams({ cursor: ["a", "b"] }).cursor).toBeNull();
    expect(parseMyGamesParams({ cursor: "x".repeat(301) }).cursor).toBeNull();
  });
});

describe("myGamesHref", () => {
  it("keeps Upcoming parameter-free and encodes the rest", () => {
    expect(myGamesHref("upcoming")).toBe("/my-games");
    expect(myGamesHref("hosting")).toBe("/my-games?view=hosting");
    expect(myGamesHref("upcoming", "v1.n.a+b")).toBe("/my-games?cursor=v1.n.a%2Bb");
    expect(myGamesHref("hosting", "c")).toBe("/my-games?view=hosting&cursor=c");
  });
});

describe("myGamesFingerprint", () => {
  it("differs per view and from discovery's, so cursors can't cross over", () => {
    const up = myGamesFingerprint("upcoming");
    const host = myGamesFingerprint("hosting");
    expect(up).toMatch(/^[0-9a-f]{8}$/);
    expect(up).not.toBe(host);
    expect(up).not.toBe(filtersFingerprint(EMPTY_FILTERS));
    expect(myGamesFingerprint("upcoming")).toBe(up);
  });
});
