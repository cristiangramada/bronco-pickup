import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireStudent } from "@/components/layout/require-auth";
import { UnavailableFeature } from "@/components/layout/unavailable";
import { LoadingBlock } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Game room" };

/** Sign-in is checked here; current membership is enforced by the database when messaging is built (FR-10). */
export default function GameRoomPage({ params }: PageProps<"/games/[id]/room">) {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RoomGuard params={params} />
    </Suspense>
  );
}

async function RoomGuard({ params }: Pick<PageProps<"/games/[id]/room">, "params">) {
  const { id } = await params;
  return (
    <RequireStudent returnTo={`/games/${encodeURIComponent(id)}/room`}>
      <UnavailableFeature
        eyebrow="Participants"
        title="Game room"
        feature="Game-room messaging"
        plannedStage="the final project, after the Assignment 2 release"
        requirement="FR-10"
      />
    </RequireStudent>
  );
}
