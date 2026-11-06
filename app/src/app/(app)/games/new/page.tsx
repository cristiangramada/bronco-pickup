import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "Create a game" };

export default function CreateGamePage() {
  return (
    <UnavailableFeature eyebrow="Host" title="Create a game" feature="Game creation" plannedStage="Stage 5 (requires sign-in from Stage 3)" requirement="FR-05">
      <p className="max-w-2xl leading-relaxed text-muted">
        You will enter a title, sport, description, date and time (campus time), location, skill level, atmosphere and the maximum number of
        players.
      </p>
    </UnavailableFeature>
  );
}
