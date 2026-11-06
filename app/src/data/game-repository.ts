import { z } from "zod";
import { AppError, type FieldErrors } from "@/application/errors";
import type { GameRepository, ParticipationRepository } from "@/application/ports";
import type { DataClient } from "./client";
import { toAppError } from "./errors";
import { toGameDetail, toGameInputPayload, toParticipationResult } from "./game-dto";
import { wireFieldToFormField } from "@/domain/game-rules";

/**
 * Supabase adapters for game details, create/edit and join/leave. Every write is a single RPC call
 * (create_game, update_game, join_game, leave_game) so the database applies the locking protocol,
 * derives the actor from the session and rolls back on any error. No direct table writes.
 */

const uuid = z.uuid();

function requireGameId(gameId: string): string {
  // A malformed id cannot name a game; answer like any missing game.
  if (!uuid.safeParse(gameId).success) throw new AppError("NOT_FOUND", "This game is not available.");
  return gameId;
}

/** Field errors from create_game/update_game use the wire names; callers use the form's names. */
function gameWriteError(error: Parameters<typeof toAppError>[0], status: number): AppError {
  const err = toAppError(error, status);
  if (!err.fieldErrors) return err;
  const mapped: FieldErrors = {};
  for (const [name, messages] of Object.entries(err.fieldErrors)) {
    const field = wireFieldToFormField(name);
    mapped[field] = [...(mapped[field] ?? []), ...messages];
  }
  return new AppError(err.code, err.message, mapped);
}

export function createGameRepository(db: DataClient): GameRepository {
  return {
    async getGame(gameId) {
      const { data, error, status } = await db.rpc("get_game", { p_game_id: requireGameId(gameId) });
      if (error) throw toAppError(error, status);
      return toGameDetail(data);
    },

    async createGame(input, requestId) {
      if (!uuid.safeParse(requestId).success) {
        throw new AppError("VALIDATION", "A request id is required.", { request_id: ["Must be a UUID."] });
      }
      const { data, error, status } = await db.rpc("create_game", { p_input: toGameInputPayload(input), p_request_id: requestId });
      if (error) throw gameWriteError(error, status);
      return toGameDetail(data);
    },

    async updateGame(gameId, input, expectedVersion) {
      const { data, error, status } = await db.rpc("update_game", {
        p_game_id: requireGameId(gameId),
        p_input: toGameInputPayload(input),
        p_expected_updated_at: expectedVersion,
      });
      if (error) throw gameWriteError(error, status);
      return toGameDetail(data);
    },
  };
}

export function createParticipationRepository(db: DataClient): ParticipationRepository {
  return {
    async joinGame(gameId) {
      const { data, error, status } = await db.rpc("join_game", { p_game_id: requireGameId(gameId) });
      if (error) throw toAppError(error, status);
      return toParticipationResult(data);
    },

    async leaveGame(gameId) {
      const { data, error, status } = await db.rpc("leave_game", { p_game_id: requireGameId(gameId) });
      if (error) throw toAppError(error, status);
      return toParticipationResult(data);
    },
  };
}
