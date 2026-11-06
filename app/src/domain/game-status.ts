/**
 * Game lifecycle derivation (docs/decision-log.md D05).
 * Stored status is "active" | "removed". Displayed status is derived:
 * removed > past (starts_at <= now) > full (attendance >= capacity) > open.
 * Pure function: callers supply trusted "now" (database time on the server).
 */

export type StoredGameStatus = "active" | "removed";
export type DisplayGameStatus = "open" | "full" | "past" | "removed";

export interface GameStatusInput {
  status: StoredGameStatus;
  startsAt: Date;
  participantCount: number;
  maxPlayers: number;
}

export function deriveGameStatus(game: GameStatusInput, now: Date): DisplayGameStatus {
  if (game.status === "removed") return "removed";
  if (game.startsAt.getTime() <= now.getTime()) return "past";
  if (game.participantCount >= game.maxPlayers) return "full";
  return "open";
}

export function spotsRemaining(participantCount: number, maxPlayers: number): number {
  return Math.max(0, maxPlayers - participantCount);
}

export const STATUS_LABELS: Record<DisplayGameStatus, string> = {
  open: "Open",
  full: "Full",
  past: "Started",
  removed: "Removed",
};
