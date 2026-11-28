import { AppError } from "./errors";

export interface MessageAuthor {
  id: string;
  displayName: string;
  avatarPath: string | null;
}

export interface GameMessage {
  id: string;
  gameId: string;
  body: string;
  createdAt: string;
  author: MessageAuthor;
}

export interface MessageCursor {
  createdAt: string;
  id: string;
}

export interface MessagePage {
  items: GameMessage[];
  nextCursor: MessageCursor | null;
}

export interface MessageRepository {
  listMessages(gameId: string, cursor?: MessageCursor | null): Promise<MessagePage>;
  sendMessage(gameId: string, body: string, requestId: string): Promise<GameMessage & { unchanged: boolean }>;
}

export function normalizeMessageBody(body: unknown): string {
  if (typeof body !== "string") throw new AppError("VALIDATION", "Message text needs attention.", { body: ["Enter a message."] });
  const value = body.trim();
  if (value.length < 1 || value.length > 2000) {
    throw new AppError("VALIDATION", "Message text needs attention.", { body: ["Use 1 to 2000 characters."] });
  }
  return value;
}
