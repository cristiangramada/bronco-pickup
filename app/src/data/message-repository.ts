import type { DataClient } from "./client";
import { toAppError } from "./errors";
import type { GameMessage, MessageCursor, MessageRepository } from "@/application/messages";

type RawAuthor = { id: string; display_name: string; avatar_path: string | null };
type RawMessage = { id: string; game_id: string; body: string; created_at: string; author: RawAuthor };

function toMessage(row: RawMessage): GameMessage {
  return {
    id: row.id,
    gameId: row.game_id,
    body: row.body,
    createdAt: row.created_at,
    author: { id: row.author.id, displayName: row.author.display_name, avatarPath: row.author.avatar_path },
  };
}

export function createMessageRepository(db: DataClient): MessageRepository {
  return {
    async listMessages(gameId, cursor) {
      const { data, error, status } = await db.rpc("list_game_messages" as never, {
        p_game_id: gameId,
        p_before_created_at: cursor?.createdAt,
        p_before_id: cursor?.id,
        p_limit: 30,
      } as never);
      if (error) throw toAppError(error, status);
      const value = data as { items?: RawMessage[]; next_cursor?: MessageCursor | null };
      return { items: (value.items ?? []).map(toMessage), nextCursor: value.next_cursor ?? null };
    },
    async sendMessage(gameId, body, requestId) {
      const { data, error, status } = await db.rpc("send_message" as never, {
        p_game_id: gameId,
        p_body: body,
        p_request_id: requestId,
      } as never);
      if (error) throw toAppError(error, status);
      const value = data as { id: string; game_id: string; body: string; created_at: string; author_id: string; unchanged?: boolean };
      return {
        id: value.id,
        gameId: value.game_id,
        body: value.body,
        createdAt: value.created_at,
        author: { id: value.author_id, displayName: "You", avatarPath: null },
        unchanged: value.unchanged === true,
      };
    },
  };
}
