import { z } from "zod";
import type { MyGameCard } from "@/application/dto";
import { AppError } from "@/application/errors";
import type { MyGamesListPage, MyGamesRepository } from "@/application/ports";
import { MAX_PAGE_SIZE } from "@/domain/discovery-rules";
import type { DataClient } from "./client";
import { cardRow, pageEdges, toDiscoveryCard } from "./discovery-repository";
import { toAppError } from "./errors";

/**
 * Supabase adapter for My Games: one list_my_games call per page with the caller's own session.
 * The function takes no user id; the database reads auth.uid(), so this adapter can only ever
 * return the signed-in student's schedule. Rows are validated so schema drift fails loudly.
 */

const myCardRow = cardRow.extend({ is_organizer: z.boolean() });
const count = z.number().int().nonnegative();
const pageRow = z.object({
  items: z.array(myCardRow),
  has_more: z.boolean(),
  total: count,
  counts: z.object({ upcoming: count, hosting: count }),
});

export function toMyGamesListPage(data: unknown): MyGamesListPage {
  const parsed = pageRow.safeParse(data);
  if (!parsed.success) throw new AppError("INTERNAL", "Something went wrong. Please try again.");
  const rows = parsed.data.items;
  return {
    items: rows.map((r): MyGameCard => ({ ...toDiscoveryCard(r), isOrganizer: r.is_organizer })),
    hasMore: parsed.data.has_more,
    total: parsed.data.total,
    counts: parsed.data.counts,
    edges: pageEdges(rows),
  };
}

export function createMyGamesRepository(db: DataClient): MyGamesRepository {
  return {
    async listMyGames(view, page) {
      const limit = Math.min(Math.max(Math.trunc(page.limit), 1), MAX_PAGE_SIZE);
      const { data, error, status } = await db.rpc("list_my_games", {
        p_view: view,
        p_limit: limit,
        p_cursor_starts_at: page.after?.startsAt,
        p_cursor_id: page.after?.id,
        p_direction: page.after?.direction ?? "next",
      });
      if (error) throw toAppError(error, status);
      return toMyGamesListPage(data);
    },
  };
}
