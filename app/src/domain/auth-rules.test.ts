import { describe, expect, it } from "vitest";
import {
  DEFAULT_AFTER_SIGN_IN,
  displayNameProblem,
  emailProblem,
  isCppEmail,
  isProtectedPath,
  normalizeEmail,
  passwordProblem,
  safeNextPath,
  signInHref,
} from "./auth-rules";

describe("email eligibility (D01/A01)", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizeEmail("  Bronco@CPP.EDU ")).toBe("bronco@cpp.edu");
    expect(isCppEmail("  Bronco@CPP.EDU ")).toBe(true);
  });

  it.each([
    "bronco@gmail.com",
    "bronco@mail.cpp.edu",
    "bronco@cpp.edu.evil.com",
    "bronco@evilcpp.edu",
    "bronco@cpp.edu.",
    "bronco@cpp-edu.com",
    "bronco@@cpp.edu",
    "@cpp.edu",
    "bron co@cpp.edu",
    "bronco@cpp.edu@evil.com",
    "",
  ])("rejects %j", (email) => {
    expect(isCppEmail(email)).toBe(false);
    expect(emailProblem(email)).not.toBeNull();
  });

  it("explains each problem", () => {
    expect(emailProblem("")).toMatch(/enter your @cpp\.edu/i);
    expect(emailProblem("not-an-email")).toMatch(/valid email/i);
    expect(emailProblem("x@mail.cpp.edu")).toMatch(/subdomains/i);
    expect(emailProblem(`${"a".repeat(250)}@cpp.edu`)).toMatch(/too long/i);
    expect(emailProblem("bronco@cpp.edu")).toBeNull();
  });
});

describe("password policy (A09: 8–72)", () => {
  it("accepts the bounds and rejects outside them", () => {
    expect(passwordProblem("a".repeat(7))).toMatch(/at least 8/);
    expect(passwordProblem("a".repeat(8))).toBeNull();
    expect(passwordProblem("a".repeat(72))).toBeNull();
    expect(passwordProblem("a".repeat(73))).toMatch(/at most 72/);
  });
});

describe("display name (D06: 1–80)", () => {
  it("trims and bounds", () => {
    expect(displayNameProblem("   ")).not.toBeNull();
    expect(displayNameProblem(" Maya ")).toBeNull();
    expect(displayNameProblem("a".repeat(80))).toBeNull();
    expect(displayNameProblem("a".repeat(81))).not.toBeNull();
  });
});

describe("safeNextPath (D07: local redirects only)", () => {
  it("keeps local paths with query and hash", () => {
    expect(safeNextPath("/games/123?tab=roster#top")).toBe("/games/123?tab=roster#top");
    expect(safeNextPath("/my-games")).toBe("/my-games");
  });

  it.each([
    "https://evil.example/phish",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/%0d%0aSet-Cookie:x",
    "/%5c%5cevil.example",
    "/%E0%A4%A",
    "javascript:alert(1)",
    "data:text/html,hi",
    "games",
    "/sign-in",
    "/sign-in?next=/x",
    "/register",
    "/reset-password",
    "/auth/confirm?token_hash=x",
    "/auth",
    "/api/health",
    "\t/games",
    "/games\n",
    "",
    "/".padEnd(3000, "a"),
  ])("rejects %j", (raw) => {
    expect(safeNextPath(raw)).toBe(DEFAULT_AFTER_SIGN_IN);
  });

  it("ignores non-strings and uses the fallback", () => {
    expect(safeNextPath(undefined)).toBe("/games");
    expect(safeNextPath(["/x"])).toBe("/games");
    expect(safeNextPath("https://evil.example", undefined, "")).toBe("");
  });

  it("reduces an absolute URL on the allowed origin to its path", () => {
    expect(safeNextPath("http://localhost:3000/games/abc?x=1", "http://localhost:3000")).toBe("/games/abc?x=1");
    expect(safeNextPath("http://localhost:3000", "http://localhost:3000")).toBe("/");
    expect(safeNextPath("http://localhost:3001/games", "http://localhost:3000")).toBe("/games");
    expect(safeNextPath("http://localhost:3000.evil.com/games", "http://localhost:3000")).toBe("/games");
    expect(safeNextPath("http://localhost:3000/sign-in", "http://localhost:3000")).toBe("/games");
    expect(safeNextPath("not a url", "http://localhost:3000")).toBe("/games");
  });
});

describe("protected routes", () => {
  it.each(["/games/new", "/games/abc/edit", "/games/abc/room", "/my-games", "/profile", "/admin/reports", "/admin"])("%s needs sign-in", (p) => {
    expect(isProtectedPath(p)).toBe(true);
  });

  it.each(["/games", "/games/abc", "/sign-in", "/register", "/preview", "/", "/profiles", "/my-games-x", "/games/abc/editor"])("%s is public", (p) => {
    expect(isProtectedPath(p)).toBe(false);
  });

  it("builds sign-in links that keep a safe return path", () => {
    expect(signInHref("/games/abc?x=1")).toBe("/sign-in?next=%2Fgames%2Fabc%3Fx%3D1");
    expect(signInHref("//evil.example")).toBe("/sign-in");
    expect(signInHref("/sign-in")).toBe("/sign-in");
    expect(signInHref(null)).toBe("/sign-in");
  });
});
