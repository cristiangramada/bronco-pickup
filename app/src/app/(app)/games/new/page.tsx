import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireStudent } from "@/components/layout/require-auth";
import { UnavailableFeature } from "@/components/layout/unavailable";
import { LoadingBlock } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Create a game" };

export default function CreateGamePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RequireStudent returnTo="/games/new">
        <UnavailableFeature eyebrow="Host" title="Create a game" feature="Game creation" plannedStage="Stage 5" requirement="FR-05">
          <p className="max-w-2xl leading-relaxed text-muted">
            You will enter a title, sport, description, date and time (campus time), location, skill level, atmosphere and the maximum number of
            players.
          </p>
        </UnavailableFeature>
      </RequireStudent>
    </Suspense>
  );
}
