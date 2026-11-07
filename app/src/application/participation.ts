import type { ParticipationResult } from "./dto";
import { AppError, type ErrorCode } from "./errors";
import type { ParticipationRepository } from "./ports";

/**
 * Join and leave use cases (FR-08, FR-09; UC-08). They run as the signed-in student through the
 * ParticipationRepository port: join_game / leave_game take only the game id, derive the actor from
 * the session, lock the game row and re-check active status, start time, membership, committed count
 * and capacity. Nothing here accepts a user id, a count or a status from the browser.
 *
 * Every outcome is definite (committed, or certainly refused) except `uncertain`, which means the
 * request may or may not have committed. Both operations are idempotent, so retrying is always safe.
 */

export type ParticipationAction = "join" | "leave";

export type ParticipationOutcome =
  | {
      ok: true;
      /** joined / left: this request changed the membership. already_joined / not_member: it was already so. */
      kind: "joined" | "already_joined" | "left" | "not_member";
      title: string;
      message: string;
      /** Committed state after the request (counted under the game lock). */
      result: ParticipationResult;
    }
  | {
      ok: false;
      kind: "full" | "started" | "unavailable" | "forbidden" | "signed_out" | "uncertain";
      code: ErrorCode;
      title: string;
      message: string;
    };

/** Definite outcomes change or confirm committed state; the page should re-read it. */
export function isDefinite(outcome: ParticipationOutcome): boolean {
  return outcome.ok || outcome.kind !== "uncertain";
}

function spots(n: number): string {
  return n === 0 ? "No spots are left." : `${n} spot${n === 1 ? "" : "s"} left.`;
}

function players(r: ParticipationResult): string {
  return `${r.participantCount} of ${r.maxPlayers} players`;
}

function success(action: ParticipationAction, r: ParticipationResult): ParticipationOutcome {
  if (action === "join") {
    return r.changed
      ? { ok: true, kind: "joined", result: r, title: "You're in", message: `You're on the player list (${players(r)}). ${spots(r.spotsLeft)}` }
      : {
          ok: true,
          kind: "already_joined",
          result: r,
          title: "You're already on the player list",
          message: "Nothing changed: you had already joined this game, maybe in another tab.",
        };
  }
  return r.changed
    ? {
        ok: true,
        kind: "left",
        result: r,
        title: "You left this game",
        message: `Your spot is open for someone else (${players(r)}). You can join again while spots are left.`,
      }
    : {
        ok: true,
        kind: "not_member",
        result: r,
        title: "You weren't on the player list",
        message: "Nothing changed: you had already left this game, maybe in another tab.",
      };
}

export const UNCERTAIN_JOIN_MESSAGE =
  "We couldn't confirm whether you joined. Choose Join this game again: you won't be added twice. Or reload the page to check the player list.";
export const UNCERTAIN_LEAVE_MESSAGE =
  "We couldn't confirm whether you left. Choose Leave game again, or reload the page to check the player list.";

/** The outcome for a failed join/leave (also used when the database client itself can't be created). */
export function failureOutcome(action: ParticipationAction, err: unknown): ParticipationOutcome {
  const e = err instanceof AppError ? err : new AppError("INTERNAL", "Something went wrong. Please try again.");
  switch (e.code) {
    case "FULL":
      return {
        ok: false,
        kind: "full",
        code: e.code,
        title: "This game is full",
        message: "Someone took the last spot before your request arrived. You weren't added.",
      };
    case "STARTED":
      return {
        ok: false,
        kind: "started",
        code: e.code,
        title: "This game has started",
        message: `Joining and leaving stop at the start time, so nothing changed${action === "leave" ? " and you're still on the player list" : ""}.`,
      };
    case "NOT_FOUND":
      // Missing and removed games share one answer (contracts: shared NOT_FOUND).
      return { ok: false, kind: "unavailable", code: e.code, title: "This game isn't available", message: "It may have been removed. Nothing changed." };
    case "UNAUTHENTICATED":
      return { ok: false, kind: "signed_out", code: e.code, title: "You're signed out", message: "Your session has ended. Sign in again, then come back to this game." };
    case "FORBIDDEN":
      // The database's own reason: organizer leaving, unconfirmed account or missing profile.
      return { ok: false, kind: "forbidden", code: e.code, title: action === "join" ? "You can't join this game" : "You can't leave this game", message: e.message };
    default:
      // Network failure, service down, rate limit or an unexpected error: the write may have committed.
      return {
        ok: false,
        kind: "uncertain",
        code: e.code,
        title: action === "join" ? "Join not confirmed" : "Leave not confirmed",
        message: action === "join" ? UNCERTAIN_JOIN_MESSAGE : UNCERTAIN_LEAVE_MESSAGE,
      };
  }
}

export async function changeParticipation(repo: ParticipationRepository, action: ParticipationAction, gameId: string): Promise<ParticipationOutcome> {
  try {
    const result = action === "join" ? await repo.joinGame(gameId) : await repo.leaveGame(gameId);
    return success(action, result);
  } catch (err) {
    return failureOutcome(action, err);
  }
}
