import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthGateway } from "@/application/auth";

/**
 * Trusted session helpers: the viewer always comes from the gateway (Auth server + RLS profile),
 * failures resolve to a visitor, protected pages redirect visitors, and the recovery marker and
 * auth-cookie cleanup touch only their own cookies. Real cookies and Auth are exercised end to end
 * by e2e/auth.spec.ts.
 */

class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`);
  }
}

const jar = new Map<string, { value: string; options?: Record<string, unknown> }>();
const store = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
  getAll: () => [...jar.entries()].map(([name, c]) => ({ name, value: c.value })),
  set: vi.fn((name: string, value: string, options?: Record<string, unknown>) => void jar.set(name, { value, options })),
  delete: vi.fn((name: string) => void jar.delete(name)),
};
const connection = vi.fn(async () => {});
const gateway = { getUser: vi.fn(), getOwnProfile: vi.fn(), ensureProfile: vi.fn() };
const createAuthGateway = vi.fn((): AuthGateway => gateway as unknown as AuthGateway);
const createServerDataClient = vi.fn(async () => ({}));

vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("next/server", () => ({ connection: () => connection() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
// React's request-scoped cache() only deduplicates inside a server render; call straight through here.
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("@/data/auth-gateway", () => ({ createAuthGateway: () => createAuthGateway() }));
vi.mock("@/data/supabase-server", () => ({ createServerDataClient: () => createServerDataClient() }));

const session = await import("./session");

const PROFILE = { displayName: "Ana", avatarPath: null, role: "student" as const };

beforeEach(() => {
  vi.clearAllMocks();
  jar.clear();
  createServerDataClient.mockResolvedValue({});
  gateway.getUser.mockResolvedValue({ id: "user-1", email: "ana@cpp.edu", emailConfirmed: true });
  gateway.getOwnProfile.mockResolvedValue(PROFILE);
});

describe("getViewer", () => {
  it("resolves the signed-in student at request time (after connection())", async () => {
    expect(await session.getViewer()).toEqual({ status: "student", userId: "user-1", email: "ana@cpp.edu", profile: PROFILE });
    expect(connection).toHaveBeenCalled();
    expect(gateway.getOwnProfile).toHaveBeenCalledWith("user-1");
  });

  it("a revoked or invalid session is a visitor", async () => {
    gateway.getUser.mockResolvedValue(null);
    expect(await session.getViewer()).toEqual({ status: "visitor" });
  });

  it("missing configuration or an unreachable Auth server is a visitor, never an error page", async () => {
    createServerDataClient.mockRejectedValueOnce(new Error("NEXT_PUBLIC_SUPABASE_URL is not set"));
    expect(await session.getViewer()).toEqual({ status: "visitor" });
    gateway.getUser.mockRejectedValueOnce(new Error("fetch failed"));
    expect(await session.getViewer()).toEqual({ status: "visitor" });
  });
});

describe("requireSignedIn", () => {
  it("returns the student", async () => {
    expect(await session.requireSignedIn("/my-games")).toMatchObject({ status: "student", userId: "user-1" });
  });

  it("sends visitors to sign-in with the page to come back to", async () => {
    gateway.getUser.mockResolvedValue(null);
    await expect(session.requireSignedIn("/games/abc/edit")).rejects.toMatchObject({ to: "/sign-in?next=%2Fgames%2Fabc%2Fedit" });
  });
});

describe("recovery marker", () => {
  it("is an httpOnly, lax, 15-minute cookie bound to one user", async () => {
    await session.markRecovery("user-1");
    expect(store.set).toHaveBeenCalledWith("bp_recovery", "user-1", expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 900 }));
    expect(await session.hasRecoveryFor("user-1")).toBe(true);
    expect(await session.hasRecoveryFor("user-2")).toBe(false);
    await session.clearRecovery();
    expect(await session.hasRecoveryFor("user-1")).toBe(false);
  });

  it("is Secure in production builds", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await session.markRecovery("user-1");
    expect(store.set.mock.calls[0][2]).toMatchObject({ secure: true });
    vi.unstubAllEnvs();
  });
});

describe("clearAuthCookies", () => {
  it("removes every Supabase auth-token cookie (including chunks) and nothing else", async () => {
    for (const name of ["sb-127-auth-token", "sb-127-auth-token.0", "sb-127-auth-token.1", "sb-127-auth-token-code-verifier", "bp_recovery", "theme"]) {
      jar.set(name, { value: "x" });
    }
    await session.clearAuthCookies();
    expect([...jar.keys()].sort()).toEqual(["bp_recovery", "theme"]);
  });
});

describe("getAuthGateway", () => {
  it("is built on the caller's own cookie client", async () => {
    await session.getAuthGateway();
    expect(createServerDataClient).toHaveBeenCalled();
    expect(createAuthGateway).toHaveBeenCalled();
  });
});
