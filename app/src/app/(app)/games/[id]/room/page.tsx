import type { Metadata } from "next";
import { Suspense } from "react";
import { AppError } from "@/application/errors";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { createGameRepository } from "@/data/game-repository";
import { createMessageRepository } from "@/data/message-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { MessageRoom } from "@/features/messages/message-room";
import { requireSignedIn } from "@/server/session";

export const metadata: Metadata = { title: "Game room" };

export default function GameRoomPage({ params }: PageProps<"/games/[id]/room">) {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RoomGuard params={params} />
    </Suspense>
  );
}

async function RoomGuard({ params }: Pick<PageProps<"/games/[id]/room">, "params">) {
  const { id } = await params;
  await requireSignedIn(`/games/${encodeURIComponent(id)}/room`);
  let game: Awaited<ReturnType<ReturnType<typeof createGameRepository>["getGame"]>> | null = null;
  let page: Awaited<ReturnType<ReturnType<typeof createMessageRepository>["listMessages"]>> | null = null;
  let errorCode: AppError["code"] | null = null;
  try {
    const client = await createServerDataClient();
    game = await createGameRepository(client).getGame(id);
    page = await createMessageRepository(client).listMessages(id);
  } catch (error) {
    errorCode = error instanceof AppError ? error.code : "UNAVAILABLE";
  }
  if (errorCode === "FORBIDDEN") return <Notice tone="warning" title="Participants only"><p>Only current participants can read this game room.</p></Notice>;
  if (errorCode === "NOT_FOUND") return <Notice tone="warning" title="Game unavailable"><p>This game room is not available.</p></Notice>;
  if (errorCode) return <Notice tone="error" title="Room unavailable"><p>We couldn&apos;t load the messages. Try again shortly.</p></Notice>;
  if (!game || !page) return <Notice tone="error" title="Room unavailable"><p>We couldn&apos;t load the messages. Try again shortly.</p></Notice>;
  if (!game.viewer?.isMember && !game.viewer?.isOrganizer) return <Notice tone="warning" title="Participants only"><p>Join this game to read and send messages in its room.</p></Notice>;
  return <MessageRoom gameId={id} initialMessages={page.items} initialNextCursor={page.nextCursor} canPost={game.status !== "past"} />;
}
