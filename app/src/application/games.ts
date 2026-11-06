import type { GameDetail } from "./dto";
import { AppError, type ErrorCode, type FieldErrors } from "./errors";
import type { GameRepository } from "./ports";
import { toCampusLocal } from "@/domain/campus-local-time";
import { gameInputToFormValues, parseGameForm, type GameFormValues } from "@/domain/game-rules";

/**
 * Game management use cases (FR-05, FR-06). They run as the signed-in student through the
 * GameRepository port; the database derives the organizer from the session, locks the game row and
 * re-validates everything (create_game / update_game). Nothing here accepts an organizer id,
 * status or timestamps from a form.
 */

export type GameFormResult =
  | {
      ok: true;
      gameId: string;
      message: string;
      /** Edit only: the save changed nothing, so nothing was written. */
      unchanged?: boolean;
    }
  | {
      ok: false;
      message: string;
      code: ErrorCode;
      fieldErrors?: FieldErrors;
      /** What the student submitted, so a failed save never loses their input. */
      values?: GameFormValues;
      /** Create only: the request id the next attempt must use (same one for a safe retry). */
      requestId?: string;
      /** Edit only, VERSION_CONFLICT: the latest saved details and their version. */
      latest?: { version: string; values: GameFormValues };
    };

const INVALID = "Some game details need attention.";

export const UNCERTAIN_CREATE_MESSAGE =
  "We couldn't confirm whether your game was published. Your details are still here. Choose Publish game again: it won't be published twice.";
export const UNCERTAIN_EDIT_MESSAGE =
  "We couldn't confirm whether your changes were saved. Your edits are still here. Choose Save changes again, or open the game to check.";

function isTransient(code: ErrorCode): boolean {
  return code === "UNAVAILABLE" || code === "INTERNAL" || code === "RATE_LIMITED";
}

function asAppError(err: unknown): AppError {
  return err instanceof AppError ? err : new AppError("INTERNAL", "Something went wrong. Please try again.");
}

/** Edit-form values for a stored game (campus local time, D04). */
export function gameToFormValues(game: GameDetail): GameFormValues {
  const local = toCampusLocal(game.startsAt);
  return gameInputToFormValues({
    title: game.title,
    sport: game.sport,
    description: game.description,
    localDate: local.localDate,
    localTime: local.localTime,
    utcOffset: local.utcOffset,
    location: game.location,
    skillLevel: game.skillLevel,
    atmosphere: game.atmosphere,
    maxPlayers: game.maxPlayers,
  });
}

export interface CreateDeps {
  repo: GameRepository;
  now: () => Date;
  newRequestId: () => string;
}

export async function createGame(deps: CreateDeps, values: GameFormValues, requestId: string): Promise<GameFormResult> {
  const parsed = parseGameForm(values, { now: deps.now() });
  if (!parsed.ok) return { ok: false, code: "VALIDATION", message: INVALID, fieldErrors: parsed.fieldErrors, values, requestId };

  try {
    const game = await deps.repo.createGame(parsed.value, requestId);
    return { ok: true, gameId: game.id, message: "Game published." };
  } catch (err) {
    const e = asAppError(err);
    if (e.code === "IDEMPOTENCY_CONFLICT") {
      // This form already published a game with other details (e.g. Back after publishing, then edits).
      // A fresh id lets the student publish these details as a separate game, knowingly.
      return {
        ok: false,
        code: e.code,
        message:
          "This form already published a game with different details. Your new details are still here: choose Publish game again to publish them as a separate game.",
        values,
        requestId: deps.newRequestId(),
      };
    }
    if (e.code === "VALIDATION") return { ok: false, code: e.code, message: e.message || INVALID, fieldErrors: e.fieldErrors, values, requestId };
    if (isTransient(e.code)) return { ok: false, code: e.code, message: UNCERTAIN_CREATE_MESSAGE, values, requestId };
    return { ok: false, code: e.code, message: e.message, values, requestId };
  }
}

export interface UpdateDeps {
  repo: GameRepository;
  now: () => Date;
}

export async function updateGame(deps: UpdateDeps, gameId: string, values: GameFormValues, expectedVersion: string): Promise<GameFormResult> {
  const parsed = parseGameForm(values, { now: deps.now() });
  if (!parsed.ok) return { ok: false, code: "VALIDATION", message: INVALID, fieldErrors: parsed.fieldErrors, values };
  if (!expectedVersion) {
    return { ok: false, code: "VERSION_CONFLICT", message: "This form is out of date. Reload the page to edit the latest details.", values };
  }

  try {
    const game = await deps.repo.updateGame(gameId, parsed.value, expectedVersion);
    // update_game moves updated_at only when an editable field changed (A06).
    if (game.version === expectedVersion) return { ok: true, gameId: game.id, message: "Nothing changed, so there was nothing to save.", unchanged: true };
    return { ok: true, gameId: game.id, message: "Changes saved." };
  } catch (err) {
    const e = asAppError(err);
    if (e.code === "VERSION_CONFLICT") {
      let latest: { version: string; values: GameFormValues } | undefined;
      try {
        const current = await deps.repo.getGame(gameId);
        latest = { version: current.version, values: gameToFormValues(current) };
      } catch {
        latest = undefined;
      }
      return {
        ok: false,
        code: e.code,
        message: "This game was changed after you opened this page, maybe in another tab. Nothing was saved, and your edits are still here.",
        values,
        latest,
      };
    }
    if (e.code === "VALIDATION") return { ok: false, code: e.code, message: e.message || INVALID, fieldErrors: e.fieldErrors, values };
    if (isTransient(e.code)) return { ok: false, code: e.code, message: UNCERTAIN_EDIT_MESSAGE, values };
    return { ok: false, code: e.code, message: e.message, values };
  }
}

/** What the edit page may show for this viewer and game. */
export type EditAccess =
  | { kind: "editable"; game: GameDetail; values: GameFormValues }
  | { kind: "not_found" }
  | { kind: "forbidden"; game: GameDetail }
  | { kind: "started"; game: GameDetail }
  | { kind: "error"; message: string };

/**
 * The edit page's own check (UX only): the database still decides on save. A viewer who isn't the
 * organizer never receives the form.
 */
export async function loadGameForEdit(repo: GameRepository, gameId: string): Promise<EditAccess> {
  let game: GameDetail;
  try {
    game = await repo.getGame(gameId);
  } catch (err) {
    const e = asAppError(err);
    if (e.code === "NOT_FOUND") return { kind: "not_found" };
    return { kind: "error", message: e.message };
  }
  if (!game.viewer?.isOrganizer) return { kind: "forbidden", game };
  if (game.status === "past") return { kind: "started", game };
  return { kind: "editable", game, values: gameToFormValues(game) };
}
