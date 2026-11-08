"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createGame, updateGame, type GameFormResult } from "@/application/games";
import { createGameRepository } from "@/data/game-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { GAME_FORM_FIELDS, type GameFormValues } from "@/domain/game-rules";
import { getViewer } from "@/server/session";

/**
 * Game create/edit Server Actions (FR-05, FR-06). Same-origin POSTs only (Next.js checks Origin
 * against Host). Each action re-validates the session and uses the caller's own cookie client, so
 * create_game/update_game run as that student: the organizer is always auth.uid(), and only the
 * organizer can edit. Hidden fields carry only the request id, game id and version token; none of
 * them can grant anything the database wouldn't allow anyway.
 *
 * After a committed create or edit every page is revalidated (as join/leave do), so discovery, the
 * details page and the organizer's My Games show the saved game on the next visit, including pages
 * kept in the client router cache.
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function formValues(formData: FormData): GameFormValues {
  return Object.fromEntries(GAME_FORM_FIELDS.map((f) => [f, text(formData, f)])) as unknown as GameFormValues;
}

async function sessionProblem(values: GameFormValues): Promise<Extract<GameFormResult, { ok: false }> | null> {
  const viewer = await getViewer();
  if (viewer.status === "visitor") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Your session has ended. Sign in again, then come back to this page.", values };
  }
  if (viewer.status === "profile_missing") {
    return { ok: false, code: "FORBIDDEN", message: "Your profile isn't set up yet. Reload the page and choose Try again.", values };
  }
  return null;
}

export async function createGameAction(_prev: GameFormResult | null, formData: FormData): Promise<GameFormResult> {
  const values = formValues(formData);
  const requestId = text(formData, "requestId");
  const problem = await sessionProblem(values);
  if (problem) return { ...problem, requestId };
  let result: GameFormResult;
  try {
    const repo = createGameRepository(await createServerDataClient());
    result = await createGame({ repo, now: () => new Date(), newRequestId: randomUUID }, values, requestId);
  } catch {
    return { ok: false, code: "UNAVAILABLE", message: "Games are unavailable right now. Try again shortly.", values, requestId };
  }
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function updateGameAction(_prev: GameFormResult | null, formData: FormData): Promise<GameFormResult> {
  const values = formValues(formData);
  const problem = await sessionProblem(values);
  if (problem) return problem;
  let result: GameFormResult;
  try {
    const repo = createGameRepository(await createServerDataClient());
    result = await updateGame({ repo, now: () => new Date() }, text(formData, "gameId"), values, text(formData, "version"));
  } catch {
    return { ok: false, code: "UNAVAILABLE", message: "Games are unavailable right now. Try again shortly.", values };
  }
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
