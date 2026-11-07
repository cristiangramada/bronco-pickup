import { describe, expect, it, vi } from "vitest";
import { discoverGames, DISCOVERY_ERROR_MESSAGE } from "./discovery";
import type { DiscoveryCard } from "./dto";
import { AppError } from "./errors";
import type { DiscoveryRepository, GameListPage } from "./ports";
import { decodeCursor, EMPTY_FILTERS, encodeCursor, filtersFingerprint } from "@/domain/discovery-rules";

/**
 * Cursor handling of the discovery use case with a fake repository. The real paging, filtering and
 * counting run in the database: tests/db/discovery.test.ts.
 */

const card = (n: number): DiscoveryCard => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  title: `Game ${n}`,
  sport: "basketball",
  startsAt: new Date(Date.UTC(2030, 0, n)).toISOString(),
  location: "bric",
  skillLevel: "all_levels",
  atmosphere: "casual",
  participantCount: 1,
  maxPlayers: 10,
  spotsLeft: 9,
  status: "open",
  organizerName: null,
});

function pageOf(cards: DiscoveryCard[], hasMore: boolean, total = 99): GameListPage {
  const key = (c: DiscoveryCard) => ({ startsAt: `${c.startsAt.slice(0, 19)}.000001+00:00`, id: c.id });
  return { items: cards, hasMore, total, edges: cards.length ? { first: key(cards[0]), last: key(cards[cards.length - 1]) } : null };
}

function repoReturning(page: GameListPage) {
  const listGames = vi.fn<DiscoveryRepository["listGames"]>().mockResolvedValue(page);
  return { repo: { listGames }, listGames };
}

const fp = filtersFingerprint(EMPTY_FILTERS);

describe("discoverGames", () => {
  it("first page: only a next cursor, carrying the exact last sort key", async () => {
    const { repo, listGames } = repoReturning(pageOf([card(1), card(2)], true, 5));
    const result = await discoverGames(repo, EMPTY_FILTERS, null, 2);
    expect(listGames).toHaveBeenCalledWith(EMPTY_FILTERS, { limit: 2, after: null });
    if (!result.ok) throw new Error("expected ok");
    expect(result.cursorReset).toBe(false);
    expect(result.page.isFirstPage).toBe(true);
    expect(result.page.total).toBe(5);
    expect(result.page.prevCursor).toBeNull();
    expect(decodeCursor(result.page.nextCursor!)).toEqual({ direction: "next", startsAt: "2030-01-02T00:00:00.000001+00:00", id: card(2).id, fingerprint: fp });
  });

  it("last forward page: previous cursor from the first item, no next", async () => {
    const after = encodeCursor({ direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id, fingerprint: fp });
    const { repo, listGames } = repoReturning(pageOf([card(3)], false));
    const result = await discoverGames(repo, EMPTY_FILTERS, after, 2);
    expect(listGames.mock.calls[0][1]).toEqual({ limit: 2, after: { direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id } });
    if (!result.ok) throw new Error("expected ok");
    expect(result.page.isFirstPage).toBe(false);
    expect(result.page.nextCursor).toBeNull();
    expect(decodeCursor(result.page.prevCursor!)).toMatchObject({ direction: "prev", id: card(3).id });
  });

  it("backward page: always a next cursor; previous only when more exist", async () => {
    const before = encodeCursor({ direction: "prev", startsAt: "2030-01-03T00:00:00+00:00", id: card(3).id, fingerprint: fp });
    const more = await discoverGames(repoReturning(pageOf([card(1), card(2)], true)).repo, EMPTY_FILTERS, before, 2);
    if (!more.ok) throw new Error("expected ok");
    expect(decodeCursor(more.page.nextCursor!)).toMatchObject({ direction: "next", id: card(2).id });
    expect(decodeCursor(more.page.prevCursor!)).toMatchObject({ direction: "prev", id: card(1).id });

    const start = await discoverGames(repoReturning(pageOf([card(1), card(2)], false)).repo, EMPTY_FILTERS, before, 2);
    if (!start.ok) throw new Error("expected ok");
    expect(start.page.prevCursor).toBeNull();
    expect(start.page.nextCursor).not.toBeNull();
  });

  it("an empty later page offers no cursors (the page shows a first-page link)", async () => {
    const after = encodeCursor({ direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id, fingerprint: fp });
    const result = await discoverGames(repoReturning(pageOf([], false, 0)).repo, EMPTY_FILTERS, after);
    if (!result.ok) throw new Error("expected ok");
    expect(result.page).toMatchObject({ items: [], nextCursor: null, prevCursor: null, isFirstPage: false });
  });

  it("a cursor made for other filters, or a malformed one, restarts at the first page", async () => {
    const other = encodeCursor({ direction: "next", startsAt: "2030-01-02T00:00:00+00:00", id: card(2).id, fingerprint: filtersFingerprint({ ...EMPTY_FILTERS, sport: "tennis" }) });
    for (const text of [other, "v1.n.zzz", "nonsense"]) {
      const { repo, listGames } = repoReturning(pageOf([card(1)], false));
      const result = await discoverGames(repo, EMPTY_FILTERS, text);
      expect(listGames.mock.calls[0][1].after).toBeNull();
      if (!result.ok) throw new Error("expected ok");
      expect(result.cursorReset).toBe(true);
      expect(result.page.isFirstPage).toBe(true);
    }
  });

  it("turns repository failures into a retryable error without details", async () => {
    for (const err of [new AppError("UNAVAILABLE", "db down"), new Error("socket hang up")]) {
      const repo: DiscoveryRepository = { listGames: vi.fn().mockRejectedValue(err) };
      const result = await discoverGames(repo, EMPTY_FILTERS, null);
      expect(result).toEqual({ ok: false, code: err instanceof AppError ? "UNAVAILABLE" : "INTERNAL", message: DISCOVERY_ERROR_MESSAGE });
    }
  });
});
