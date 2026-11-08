import type { DisplayGameStatus } from "@/domain/game-status";
import type { Atmosphere, Location, SkillLevel, Sport } from "@/domain/vocabulary";

/**
 * Data shapes passed from application services to presentation.
 * Dates are ISO UTC strings (contracts: "never relative prototype strings").
 */
export interface GameSummary {
  id: string;
  title: string;
  sport: Sport;
  startsAt: string;
  location: Location;
  skillLevel: SkillLevel;
  atmosphere: Atmosphere;
  participantCount: number;
  maxPlayers: number;
  status: DisplayGameStatus;
  /** A03: null for visitors (signed out or unconfirmed) — they see counts only, never names. */
  organizerName: string | null;
}

/** A discovery card (list_games): never includes organizer ids, emails, messages or moderation data. */
export type DiscoveryCard = GameSummary & { status: "open" | "full"; spotsLeft: number };

/**
 * A My Games card (list_my_games): the discovery card plus whether the viewer organizes the game.
 * Only ever built for the signed-in student's own schedule.
 */
export type MyGameCard = DiscoveryCard & { isOrganizer: boolean };

/** Limited person projection (A03: only for signed-in, confirmed students). */
export interface PersonRef {
  id: string;
  displayName: string;
  avatarPath: string | null;
}

/** Committed game details from get_game / create_game / update_game. */
export interface GameDetail {
  id: string;
  title: string;
  sport: Sport;
  description: string;
  startsAt: string;
  location: Location;
  skillLevel: SkillLevel;
  atmosphere: Atmosphere;
  maxPlayers: number;
  participantCount: number;
  spotsLeft: number;
  /** Derived with database time (D05). Removed games are never returned to ordinary users. */
  status: Exclude<DisplayGameStatus, "removed">;
  createdAt: string;
  updatedAt: string;
  /** A06: true when an editable field changed after creation ("Updated <time>" note). */
  isUpdated: boolean;
  /** Exact database updated_at, passed back as update_game's optimistic version. Do not reformat. */
  version: string;
  /** Null for visitors (A03). */
  viewer: { isOrganizer: boolean; isMember: boolean } | null;
  organizer: PersonRef | null;
  participants: (PersonRef & { isOrganizer: boolean })[] | null;
}

/** Committed participation state after join_game / leave_game. */
export interface ParticipationResult {
  gameId: string;
  isMember: boolean;
  /** False when the call was an idempotent no-op (already joined / not a member). */
  changed: boolean;
  participantCount: number;
  maxPlayers: number;
  spotsLeft: number;
  status: Exclude<DisplayGameStatus, "removed">;
}
