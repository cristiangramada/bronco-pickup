"use server";

import { randomUUID } from "node:crypto";
import { AppError } from "@/application/errors";
import { normalizeMessageBody, type GameMessage } from "@/application/messages";
import { createMessageRepository } from "@/data/message-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { getViewer } from "@/server/session";

export type MessageActionResult =
  | { ok: true; message: GameMessage & { unchanged: boolean } }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string[]> };

export async function sendGameMessageAction(gameId: string, body: string): Promise<MessageActionResult> {
  const viewer = await getViewer();
  if (viewer.status === "visitor") return { ok: false, code: "UNAUTHENTICATED", message: "Sign in to send messages." };
  try {
    const message = await createMessageRepository(await createServerDataClient()).sendMessage(gameId, normalizeMessageBody(body), randomUUID());
    return { ok: true, message };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, code: error.code, message: error.message, fieldErrors: error.fieldErrors };
    return { ok: false, code: "UNAVAILABLE", message: "Messages are temporarily unavailable. Try again." };
  }
}

export async function loadOlderMessagesAction(gameId: string, cursor: { createdAt: string; id: string }) {
  const viewer = await getViewer();
  if (viewer.status === "visitor") return { ok: false as const, code: "UNAUTHENTICATED", message: "Sign in to read messages." };
  try {
    const page = await createMessageRepository(await createServerDataClient()).listMessages(gameId, cursor);
    return { ok: true as const, page };
  } catch (error) {
    if (error instanceof AppError) return { ok: false as const, code: error.code, message: error.message };
    return { ok: false as const, code: "UNAVAILABLE", message: "Messages are temporarily unavailable. Try again." };
  }
}
