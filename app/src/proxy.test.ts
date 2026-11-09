// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The request proxy's early redirect: visitors on protected routes go to sign-in with the path and
 * query to come back to (and keep any refreshed cookies); everything else passes through. Pages and
 * the database re-check on their own; this only spares a round trip.
 */

const refreshSession = vi.fn();
vi.mock("@/data/supabase-proxy", async (original) => ({
  ...(await original<typeof import("@/data/supabase-proxy")>()),
  refreshSession: (req: NextRequest) => refreshSession(req),
}));

const { proxy, config } = await import("./proxy");

const req = (path: string) => new NextRequest(`http://localhost:3000${path}`);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("proxy", () => {
  it("redirects visitors on protected routes to sign-in, keeping path, query and refreshed cookies", async () => {
    const passthrough = NextResponse.next();
    passthrough.cookies.set("sb-127-auth-token", "", { maxAge: 0 });
    passthrough.headers.set("cache-control", "private, no-store");
    refreshSession.mockResolvedValue({ response: passthrough, userId: null });

    const res = await proxy(req("/my-games?view=hosting"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/sign-in?next=%2Fmy-games%3Fview%3Dhosting");
    expect(res.cookies.get("sb-127-auth-token")).toMatchObject({ value: "" });
    expect(res.headers.get("cache-control")).toBe("private, no-store");

    for (const path of ["/games/new", "/games/abc/edit", "/profile", "/admin/reports"]) {
      expect((await proxy(req(path))).status, path).toBe(307);
    }
  });

  it("lets signed-in students through, and visitors on public pages", async () => {
    const passthrough = NextResponse.next();
    refreshSession.mockResolvedValue({ response: passthrough, userId: "user-1" });
    expect(await proxy(req("/my-games"))).toBe(passthrough);
    refreshSession.mockResolvedValue({ response: passthrough, userId: null });
    for (const path of ["/games", "/games/abc", "/sign-in", "/register"]) expect(await proxy(req(path)), path).toBe(passthrough);
  });

  it("runs on pages only: static assets, images and health probes are skipped", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const path of ["/games", "/my-games", "/games/abc/edit", "/auth/callback"]) expect(matcher.test(path), path).toBe(true);
    // Avatar images skip it too; GET /api/avatars/... checks the session itself (getViewer) and answers 404 to visitors.
    for (const path of ["/_next/static/chunk.js", "/favicon.ico", "/api/health", "/api/health/ready", "/logo.svg", "/api/avatars/u/f.webp"]) {
      expect(matcher.test(path), path).toBe(false);
    }
  });
});
