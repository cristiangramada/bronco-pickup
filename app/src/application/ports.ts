import type { GameDetail, ParticipationResult } from "./dto";
import type { Atmosphere, Location, SkillLevel, Sport } from "@/domain/vocabulary";

/**
 * Repository ports implemented by src/data adapters. Use cases depend on these interfaces, never on
 * Supabase directly. Every method uses the caller's own session; authorization is enforced by the
 * database (RLS + RPCs), so a port can never be used to act for another user.
 * All methods throw AppError (src/application/errors.ts) on failure.
 */

/** Full editable game fields in campus local time (D04). */
export interface GameInput {
  title: string;
  sport: Sport;
  description: string;
  /** Campus date, YYYY-MM-DD. */
  localDate: string;
  /** Campus time, HH:MM (24-hour). */
  localTime: string;
  /** Required only for the repeated hour when clocks fall back. */
  utcOffset?: "-07:00" | "-08:00" | null;
  location: Location;
  skillLevel: SkillLevel;
  atmosphere: Atmosphere;
  maxPlayers: number;
}

export interface GameRepository {
  getGame(gameId: string): Promise<GameDetail>;
  /** requestId (UUID) makes retries return the same game; a different payload is IDEMPOTENCY_CONFLICT. */
  createGame(input: GameInput, requestId: string): Promise<GameDetail>;
  /** expectedVersion is GameDetail.version; a stale value is VERSION_CONFLICT. */
  updateGame(gameId: string, input: GameInput, expectedVersion: string): Promise<GameDetail>;
}

export interface ParticipationRepository {
  joinGame(gameId: string): Promise<ParticipationResult>;
  leaveGame(gameId: string): Promise<ParticipationResult>;
}

export type DatabaseHealth = "ok" | "unreachable";

export interface HealthProbe {
  checkDatabase(): Promise<DatabaseHealth>;
}
