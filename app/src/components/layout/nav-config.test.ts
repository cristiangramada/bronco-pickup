import { describe, expect, it } from "vitest";
import { activeNavHref } from "./nav-config";

describe("activeNavHref", () => {
  it.each([
    ["/games", "/games"],
    ["/games/123", "/games"],
    ["/games/123/edit", "/games"],
    ["/games/new", "/games/new"],
    ["/my-games", "/my-games"],
    ["/profile", "/profile"],
    ["/sign-in", null],
  ])("%s -> %s", (path, expected) => {
    expect(activeNavHref(path)).toBe(expected);
  });
});
