import type { DiscoveryFilters, PageDirection, SortKey } from "@/domain/discovery-rules";
import type { GameInput } from "@/domain/game-rules";
import type { MyGamesView } from "@/domain/my-games-rules";
import type { DiscoveryCard, GameDetail, MyGameCard, ParticipationResult } from "./dto";

/**
 * Repository ports implemented by src/data adapters. Use cases depend on these interfaces, never on
 * Supabase directly. Every method uses the caller's own session; authorization is enforced by the
 * database (RLS + RPCs), so a port can never be used to act for another user.
 * All methods throw AppError (src/application/errors.ts) on failure.
 */

/** Full editable game fields in campus local time (D04); defined with the rules in the domain layer. */
export type { GameInput };

export interface GameRepository {
  getGame(gameId: string): Promise<GameDetail>;
  /** requestId (UUID) makes retries return the same game; a different payload is IDEMPOTENCY_CONFLICT. */
  createGame(input: GameInput, requestId: string): Promise<GameDetail>;
  /** expectedVersion is GameDetail.version; a stale value is VERSION_CONFLICT. */
  updateGame(gameId: string, input: GameInput, expectedVersion: string): Promise<GameDetail>;
}

/** One keyset page from list_games: committed rows, counts and status derived with database time. */
export interface GameListPage {
  items: DiscoveryCard[];
  /** More matches exist beyond this page in the requested direction. */
  hasMore: boolean;
  /** Every match for these filters (ignores the cursor). */
  total: number;
  /** Exact sort keys of the first and last item (cursor material); null for an empty page. */
  edges: { first: SortKey; last: SortKey } | null;
}

export interface DiscoveryRepository {
  listGames(filters: DiscoveryFilters, page: { limit: number; after: (SortKey & { direction: PageDirection }) | null }): Promise<GameListPage>;
}

/** One keyset page of the caller's own schedule from list_my_games (same paging as GameListPage). */
export interface MyGamesListPage {
  items: MyGameCard[];
  hasMore: boolean;
  /** Every game in the requested view (ignores the cursor). */
  total: number;
  /** Both views' sizes from the same snapshot, for the view links. */
  counts: Record<MyGamesView, number>;
  edges: { first: SortKey; last: SortKey } | null;
}

/** Always the session user's schedule: there is no user parameter, so it can't name anyone else. */
export interface MyGamesRepository {
  listMyGames(view: MyGamesView, page: { limit: number; after: (SortKey & { direction: PageDirection }) | null }): Promise<MyGamesListPage>;
}

export interface ParticipationRepository {
  joinGame(gameId: string): Promise<ParticipationResult>;
  leaveGame(gameId: string): Promise<ParticipationResult>;
}

export type DatabaseHealth = "ok" | "unreachable";

export interface HealthProbe {
  checkDatabase(): Promise<DatabaseHealth>;
}
