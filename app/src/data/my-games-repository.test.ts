import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/application/errors";
import type { DataClient } from "./client";
import { createMyGamesRepository, toMyGamesListPage } from "./my-games-repository";

const row = (n: number, isOrganizer: boolean) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  title: `Game ${n}`,
  sport: "volleyball",
  starts_at: `2030-01-0${n}T18:00:00.123456+00:00`,
  location: "bric",
  skill_level: "beginner",
  atmosphere: "competitive",
  max_players: 6,
  participant_count: 6,
  spots_left: 0,
  status: "full",
  is_organizer: isOrganizer,
  organizer: { id: "11111111-1111-4111-8111-111111111111", display_name: "Org", avatar_path: null },
});

describe("toMyGamesListPage", () => {
  it("maps cards, counts and the exact keyset edges", () => {
    const page = toMyGamesListPage({ items: [row(1, true), row(2, false)], has_more: true, total: 7, counts: { upcoming: 7, hosting: 2 } });
    expect(page.items[0]).toMatchObject({ isOrganizer: true, sport: "volleyball", status: "full", spotsLeft: 0, organizerName: "Org", startsAt: "2030-01-01T18:00:00.123Z" });
    expect(page.items[1].isOrganizer).toBe(false);
    expect(page).toMatchObject({ hasMore: true, total: 7, counts: { upcoming: 7, hosting: 2 } });
    expect(page.edges).toEqual({
      first: { startsAt: "2030-01-01T18:00:00.123456+00:00", id: row(1, true).id },
      last: { startsAt: "2030-01-02T18:00:00.123456+00:00", id: row(2, false).id },
    });
  });

  it("an empty page has no edges", () => {
    expect(toMyGamesListPage({ items: [], has_more: false, total: 0, counts: { upcoming: 0, hosting: 0 } }).edges).toBeNull();
  });

  it("refuses rows that drift from the contract", () => {
    const bad = [
      null,
      { items: [{ ...row(1, true), is_organizer: "yes" }], has_more: false, total: 1, counts: { upcoming: 1, hosting: 1 } },
      { items: [], has_more: false, total: 0 },
      { items: [{ ...row(1, true), status: "past" }], has_more: false, total: 1, counts: { upcoming: 1, hosting: 1 } },
    ];
    for (const data of bad) expect(() => toMyGamesListPage(data)).toThrow(AppError);
  });
});

describe("createMyGamesRepository", () => {
  it("calls list_my_games with the view, a clamped limit and the cursor; never a user id", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { items: [], has_more: false, total: 0, counts: { upcoming: 0, hosting: 0 } }, error: null, status: 200 });
    const repo = createMyGamesRepository({ rpc } as unknown as DataClient);
    await repo.listMyGames("hosting", { limit: 500, after: { direction: "prev", startsAt: "2030-01-01T00:00:00+00:00", id: "x" } });
    expect(rpc).toHaveBeenCalledWith("list_my_games", {
      p_view: "hosting",
      p_limit: 50,
      p_cursor_starts_at: "2030-01-01T00:00:00+00:00",
      p_cursor_id: "x",
      p_direction: "prev",
    });
    await repo.listMyGames("upcoming", { limit: 0, after: null });
    expect(rpc).toHaveBeenLastCalledWith("list_my_games", { p_view: "upcoming", p_limit: 1, p_cursor_starts_at: undefined, p_cursor_id: undefined, p_direction: "next" });
  });

  it("translates database errors into the error contract", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "42501", message: "permission denied" }, status: 401 });
    await expect(createMyGamesRepository({ rpc } as unknown as DataClient).listMyGames("upcoming", { limit: 20, after: null })).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
  });
});
