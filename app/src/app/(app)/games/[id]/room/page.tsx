import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "Game room" };

export default function GameRoomPage() {
  return (
    <UnavailableFeature
      eyebrow="Participants"
      title="Game room"
      feature="Game-room messaging"
      plannedStage="the final project, after the Assignment 2 release"
      requirement="FR-10"
    />
  );
}
