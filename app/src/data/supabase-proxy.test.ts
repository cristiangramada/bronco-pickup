// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Session refresh in the request proxy (@supabase/ssr): refreshed cookies reach both the forwarded
 * request and the response, the library's no-store headers are applied, and anything other than a
 * verified `sub` claim means "no user". Real token refresh is exercised by e2e/auth.spec.ts.
 */

type CookieAdapter = {
  getAll(): { name: string; value: string }[];
  setAll(cookies: { name: string; value: string; options?: Record<string, unknown> }[], headers?: Record<string, string>): void;
};

let adapter: CookieAdapter | null = null;
const getClaims = vi.fn();
const createServerClient = vi.fn((_url: string, _key: string, options: { cookies: CookieAdapter }) => {
  adapter = options.cookies;
  return { auth: { getClaims } };
});
vi.mock("@supabase/ssr", () => ({ createServerClient: (...args: Parameters<typeof createServerClient>) => createServerClient(...args) }));

const { refreshSession, withSessionCookies } = await import("./supabase-proxy");

const request = (cookie = "") => new NextRequest("http://localhost:3000/my-games", { headers: cookie ? { cookie } : {} });

beforeEach(() => {
  vi.clearAllMocks();
  adapter = null;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key_value");
});

describe("refreshSession", () => {
  it("returns the verified user id and reads the request's cookies", async () => {
    getClaims.mockImplementation(async () => {
      expect(adapter!.getAll()).toEqual([{ name: "sb-127-auth-token", value: "old" }]);
      return { data: { claims: { sub: "user-1" } }, error: null };
    });
    const { userId } = await refreshSession(request("sb-127-auth-token=old"));
    expect(userId).toBe("user-1");
    expect(createServerClient).toHaveBeenCalledWith("http://127.0.0.1:54321", "sb_publishable_test_key_value", expect.anything());
  });

  it("writes refreshed cookies to the request and the response, with the library's cache headers", async () => {
    const req = request("sb-127-auth-token=old");
    getClaims.mockImplementation(async () => {
      adapter!.setAll([{ name: "sb-127-auth-token", value: "new", options: { httpOnly: true, path: "/" } }], {
        "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
      });
      return { data: { claims: { sub: "user-1" } }, error: null };
    });
    const { response } = await refreshSession(req);
    expect(req.cookies.get("sb-127-auth-token")?.value).toBe("new");
    expect(response.cookies.get("sb-127-auth-token")).toMatchObject({ value: "new", httpOnly: true, path: "/" });
    expect(response.headers.get("cache-control")).toMatch(/no-store/);
  });

  it("no claims, a non-string sub, or a throwing verification all mean signed out", async () => {
    getClaims.mockResolvedValueOnce({ data: null, error: { message: "invalid JWT" } });
    expect((await refreshSession(request())).userId).toBeNull();
    getClaims.mockResolvedValueOnce({ data: { claims: { sub: 42 } }, error: null });
    expect((await refreshSession(request())).userId).toBeNull();
    getClaims.mockRejectedValueOnce(new Error("JWKS fetch failed"));
    expect((await refreshSession(request())).userId).toBeNull();
  });

  it("without Supabase configuration it passes the request through as signed out", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { response, userId } = await refreshSession(request());
    expect(userId).toBeNull();
    expect(response.status).toBe(200);
    expect(createServerClient).not.toHaveBeenCalled();
  });
});

describe("withSessionCookies", () => {
  it("copies refreshed cookies and cache headers onto a redirect", () => {
    const from = NextResponse.next();
    from.cookies.set("sb-127-auth-token", "new", { httpOnly: true });
    from.headers.set("cache-control", "private, no-store");
    const to = withSessionCookies(from, NextResponse.redirect("http://localhost:3000/sign-in"));
    expect(to.cookies.get("sb-127-auth-token")?.value).toBe("new");
    expect(to.headers.get("cache-control")).toBe("private, no-store");
    expect(to.status).toBe(307);
  });

  it("adds no cache header when there was none", () => {
    const to = withSessionCookies(NextResponse.next(), NextResponse.redirect("http://localhost:3000/sign-in"));
    expect(to.headers.get("cache-control")).toBeNull();
  });
});
