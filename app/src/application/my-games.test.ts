import { describe, expect, it, vi } from "vitest";
import type { MyGameCard } from "./dto";
import { AppError } from "./errors";
import { loadMyGames, MY_GAMES_ERROR_MESSAGE, MY_GAMES_SIGNED_OUT_MESSAGE } from "./my-games";
import type { MyGamesListPage, MyGamesRepository } from "./ports";
import { decodeCursor, encodeCursor } from "@/domain/discovery-rules";
import { myGamesFingerprint } from "@/domain/my-games-rules";

/**
 * Cursor handling and outcome naming of the My Games use case with a fake repository. The schedule
 * itself (union, deduplication, lifecycle, order, counts, isolation) is computed by list_my_games
 * and tested against the real database: tests/db/my-games.test.ts.
 */

const card = (n: number, isOrganizer = false): MyGameCard => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  title: `Game ${n}`,
  sport: "basketball",
  startsAt: new Date(Date.UTC(2030, 0, n)).toISOString(),
  location: "bric",
  skillLevel: "all_levels",
  atmosphere: "casual",
  participantCount: 2,
  maxPlayers: 10,
  spotsLeft: 8,
  status: "open",
  organizerName: "Org",
  isOrganizer,
});

function pageOf(cards: MyGameCard[], hasMore: boolean): MyGamesListPage {
  const key = (c: MyGameCard) => ({ startsAt: `${c.startsAt.slice(0, 19)}.000001+00:00`, id: c.id });
  return {
    items: cards,
    hasMore,
    total: 30,
    counts: { upcoming: 30, hosting: 4 },
    edges: cards.length ? { first: key(cards[0]), last: key(cards[cards.length - 1]) } : null,
  };
}

function repo(impl: MyGamesRepository["listMyGames"]) {
  const listMyGames = vi.fn(impl);
  return { repo: { listMyGames }, listMyGames };
}

const UP = myGamesFingerprint("upcoming");
const HOST = myGamesFingerprint("hosting");

describe("loadMyGames", () => {
  it("first page: asks for the view with no cursor and offers only Later games", async () => {
    const { repo: r, listMyGames } = repo(async () => pageOf([card(1, true), card(2)], true));
    const result = await loadMyGames(r, "upcoming", null);
    expect(listMyGames).toHaveBeenCalledWith("upcoming", { limit: 20, after: null });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.cursorReset).toBe(false);
    expect(result.page).toMatchObject({ view: "upcoming", total: 30, counts: { upcoming: 30, hosting: 4 }, isFirstPage: true, prevCursor: null });
    expect(result.page.items.map((g) => g.isOrganizer)).toEqual([true, false]);
    // The next cursor carries the exact database text of the last row and this view's fingerprint.
    expect(decodeCursor(result.page.nextCursor!)).toEqual({ direction: "next", startsAt: "2030-01-02T00:00:00.000001+00:00", id: card(2).id, fingerprint: UP });
  });

  it("a later page passes the cursor through and links both ways", async () => {
    const cursor = encodeCursor({ direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id, fingerprint: HOST });
    const { repo: r, listMyGames } = repo(async () => pageOf([card(3, true)], false));
    const result = await loadMyGames(r, "hosting", cursor, 5);
    expect(listMyGames).toHaveBeenCalledWith("hosting", { limit: 5, after: { direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id } });
    if (!result.ok) throw new Error("expected ok");
    expect(result.page.isFirstPage).toBe(false);
    expect(result.page.nextCursor).toBeNull();
    expect(decodeCursor(result.page.prevCursor!)).toMatchObject({ direction: "prev", id: card(3).id, fingerprint: HOST });
  });

  it("a cursor from the other view or a malformed one restarts at the first page", async () => {
    const foreign = encodeCursor({ direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id, fingerprint: UP });
    for (const text of [foreign, "nonsense"]) {
      const { repo: r, listMyGames } = repo(async () => pageOf([card(1, true)], false));
      const result = await loadMyGames(r, "hosting", text);
      expect(listMyGames).toHaveBeenCalledWith("hosting", { limit: 20, after: null });
      expect(result).toMatchObject({ ok: true, cursorReset: true, page: { isFirstPage: true } });
    }
  });

  it("an empty schedule is a normal result", async () => {
    const { repo: r } = repo(async () => ({ items: [], hasMore: false, total: 0, counts: { upcoming: 0, hosting: 0 }, edges: null }));
    expect(await loadMyGames(r, "upcoming", null)).toMatchObject({ ok: true, page: { items: [], total: 0, nextCursor: null, prevCursor: null } });
  });

  it("names signed-out, refused and failed loads without leaking internals", async () => {
    const fail = (err: unknown) => repo(async () => Promise.reject(err)).repo;
    expect(await loadMyGames(fail(new AppError("UNAUTHENTICATED", "Sign in to continue.")), "upcoming", null)).toEqual({
      ok: false,
      kind: "signed_out",
      code: "UNAUTHENTICATED",
      message: MY_GAMES_SIGNED_OUT_MESSAGE,
    });
    expect(await loadMyGames(fail(new AppError("FORBIDDEN", "Confirm your @cpp.edu email address to continue.")), "upcoming", null)).toEqual({
      ok: false,
      kind: "forbidden",
      code: "FORBIDDEN",
      message: "Confirm your @cpp.edu email address to continue.",
    });
    expect(await loadMyGames(fail(new AppError("UNAVAILABLE", "x")), "upcoming", null)).toEqual({ ok: false, kind: "error", code: "UNAVAILABLE", message: MY_GAMES_ERROR_MESSAGE });
    expect(await loadMyGames(fail(new Error("socket hang up")), "hosting", null)).toEqual({ ok: false, kind: "error", code: "INTERNAL", message: MY_GAMES_ERROR_MESSAGE });
  });
});
