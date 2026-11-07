"use server";

import { revalidatePath } from "next/cache";
import { changeParticipation, failureOutcome, isDefinite, type ParticipationAction, type ParticipationOutcome } from "@/application/participation";
import { createParticipationRepository } from "@/data/game-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { getViewer } from "@/server/session";

/**
 * Join/leave Server Actions (FR-08, FR-09). Same-origin POSTs only (Next.js checks Origin against
 * Host). The only input is the game id; join_game / leave_game run with the caller's own cookie
 * session, so the database decides who is joining and whether there is room. No user id, count or
 * status is ever sent from the browser.
 *
 * After a definite outcome every page is revalidated, so this details page (roster, counts, status,
 * button) re-renders from committed rows in the same response, and discovery and other visited pages
 * fetch fresh data on the next visit. An uncertain outcome (lost response, service down) doesn't
 * refresh: the page would likely fail to load too, and the student is told a retry is safe.
 */

async function run(action: ParticipationAction, gameId: unknown): Promise<ParticipationOutcome> {
  const viewer = await getViewer();
  if (viewer.status === "visitor") {
    return { ok: false, kind: "signed_out", code: "UNAUTHENTICATED", title: "You're signed out", message: "Your session has ended. Sign in again, then come back to this game." };
  }
  if (viewer.status === "profile_missing") {
    return { ok: false, kind: "forbidden", code: "FORBIDDEN", title: "Your profile isn't set up yet", message: "Reload the page and choose Try again, or sign out and back in." };
  }

  let outcome: ParticipationOutcome;
  try {
    const repo = createParticipationRepository(await createServerDataClient());
    outcome = await changeParticipation(repo, action, typeof gameId === "string" ? gameId : "");
  } catch (err) {
    // Configuration or cookie problems before any request was sent.
    outcome = failureOutcome(action, err);
  }
  if (isDefinite(outcome)) revalidatePath("/", "layout");
  return outcome;
}

export async function joinGameAction(gameId: string): Promise<ParticipationOutcome> {
  return run("join", gameId);
}

export async function leaveGameAction(gameId: string): Promise<ParticipationOutcome> {
  return run("leave", gameId);
}
