import { z } from "zod";
import type { DiscoveryCard } from "@/application/dto";
import { AppError } from "@/application/errors";
import type { DiscoveryRepository, GameListPage } from "@/application/ports";
import { MAX_PAGE_SIZE } from "@/domain/discovery-rules";
import { ATMOSPHERES, LOCATION_IDS, SKILL_LEVELS, SPORT_IDS } from "@/domain/vocabulary";
import type { DataClient } from "./client";
import { toAppError } from "./errors";

/**
 * Supabase adapter for discovery: one list_games call per page. The function runs as the caller,
 * so visitors get counts only (A03); filters, counts, availability and paging are evaluated in the
 * database against committed rows. Rows are validated so schema drift fails loudly.
 */

export const timestamp = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "timestamp");

/** One list_games card row; list_my_games extends it. */
export const cardRow = z.object({
  id: z.uuid(),
  title: z.string(),
  sport: z.enum(SPORT_IDS),
  starts_at: timestamp,
  location: z.enum(LOCATION_IDS),
  skill_level: z.enum(SKILL_LEVELS.map((s) => s.id)),
  atmosphere: z.enum(ATMOSPHERES.map((a) => a.id)),
  max_players: z.number().int(),
  participant_count: z.number().int(),
  spots_left: z.number().int(),
  status: z.enum(["open", "full"]),
  organizer: z.object({ id: z.uuid(), display_name: z.string(), avatar_path: z.string().nullable() }).nullable(),
});

const pageRow = z.object({ items: z.array(cardRow), has_more: z.boolean(), total: z.number().int() });

export function toGameListPage(data: unknown): GameListPage {
  const parsed = pageRow.safeParse(data);
  if (!parsed.success) throw new AppError("INTERNAL", "Something went wrong. Please try again.");
  const rows = parsed.data.items;
  return {
    items: rows.map(toDiscoveryCard),
    hasMore: parsed.data.has_more,
    total: parsed.data.total,
    edges: pageEdges(rows),
  };
}

export function toDiscoveryCard(r: z.infer<typeof cardRow>): DiscoveryCard {
  return {
    id: r.id,
    title: r.title,
    sport: r.sport as DiscoveryCard["sport"],
    startsAt: new Date(r.starts_at).toISOString(),
    location: r.location as DiscoveryCard["location"],
    skillLevel: r.skill_level as DiscoveryCard["skillLevel"],
    atmosphere: r.atmosphere as DiscoveryCard["atmosphere"],
    maxPlayers: r.max_players,
    participantCount: r.participant_count,
    spotsLeft: r.spots_left,
    status: r.status,
    organizerName: r.organizer?.display_name ?? null,
  };
}

/** Keyset edges from the exact database text, not the re-formatted ISO value: microseconds must survive. */
export function pageEdges(rows: { id: string; starts_at: string }[]): GameListPage["edges"] {
  const first = rows[0];
  const last = rows[rows.length - 1];
  return first && last ? { first: { startsAt: first.starts_at, id: first.id }, last: { startsAt: last.starts_at, id: last.id } } : null;
}

export function createDiscoveryRepository(db: DataClient): DiscoveryRepository {
  return {
    async listGames(filters, page) {
      const limit = Math.min(Math.max(Math.trunc(page.limit), 1), MAX_PAGE_SIZE);
      const { data, error, status } = await db.rpc("list_games", {
        p_query: filters.q || undefined,
        p_sport: filters.sport ?? undefined,
        p_date: filters.date ?? undefined,
        p_location: filters.location ?? undefined,
        p_skill: filters.skill ?? undefined,
        p_atmosphere: filters.atmosphere ?? undefined,
        p_open_only: filters.availability === "open",
        p_limit: limit,
        p_cursor_starts_at: page.after?.startsAt,
        p_cursor_id: page.after?.id,
        p_direction: page.after?.direction ?? "next",
      });
      if (error) throw toAppError(error, status);
      return toGameListPage(data);
    },
  };
}
