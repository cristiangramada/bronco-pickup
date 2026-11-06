import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "Game details" };

export default function GameDetailsPage() {
  return (
    <UnavailableFeature
      eyebrow="Game"
      title="Game details"
      feature="Game details"
      plannedStage="Stage 6, with join/leave in Stage 7"
      requirement="FR-07, FR-08"
    />
  );
}
