"use server";

import { AppError } from "@/application/errors";
import { normalizeMessageBody, type GameMessage } from "@/application/messages";
import { createMessageRepository } from "@/data/message-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { getViewer } from "@/server/session";

export type MessageActionResult =
  | { ok: true; message: GameMessage & { unchanged: boolean } }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string[]> };

export async function sendGameMessageAction(gameId: string, body: string, requestId: string): Promise<MessageActionResult> {
  const viewer = await getViewer();
  if (viewer.status !== "student") return { ok: false, code: viewer.status === "visitor" ? "UNAUTHENTICATED" : "FORBIDDEN", message: "Your account cannot send messages yet." };
  try {
    const message = await createMessageRepository(await createServerDataClient()).sendMessage(gameId, normalizeMessageBody(body), requestId);
    return {
      ok: true,
      message: { ...message, author: { id: viewer.userId, displayName: viewer.profile.displayName, avatarPath: viewer.profile.avatarPath } },
    };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, code: error.code, message: error.message, fieldErrors: error.fieldErrors };
    return { ok: false, code: "UNAVAILABLE", message: "Messages are temporarily unavailable. Try again." };
  }
}

export async function loadLatestMessagesAction(gameId: string) {
  const viewer = await getViewer();
  if (viewer.status !== "student") return { ok: false as const, code: viewer.status === "visitor" ? "UNAUTHENTICATED" : "FORBIDDEN", message: "Your account cannot read messages yet." };
  try {
    const page = await createMessageRepository(await createServerDataClient()).listMessages(gameId);
    return { ok: true as const, page };
  } catch (error) {
    if (error instanceof AppError) return { ok: false as const, code: error.code, message: error.message };
    return { ok: false as const, code: "UNAVAILABLE", message: "Messages are temporarily unavailable. Try again." };
  }
}

export async function loadOlderMessagesAction(gameId: string, cursor: { createdAt: string; id: string }) {
  const viewer = await getViewer();
  if (viewer.status !== "student") return { ok: false as const, code: viewer.status === "visitor" ? "UNAUTHENTICATED" : "FORBIDDEN", message: "Your account cannot read messages yet." };
  try {
    const page = await createMessageRepository(await createServerDataClient()).listMessages(gameId, cursor);
    return { ok: true as const, page };
  } catch (error) {
    if (error instanceof AppError) return { ok: false as const, code: error.code, message: error.message };
    return { ok: false as const, code: "UNAVAILABLE", message: "Messages are temporarily unavailable. Try again." };
  }
}
