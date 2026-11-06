import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireStudent } from "@/components/layout/require-auth";
import { UnavailableFeature } from "@/components/layout/unavailable";
import { LoadingBlock } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "My Games" };

export default function MyGamesPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RequireStudent returnTo="/my-games">
        <UnavailableFeature eyebrow="Your schedule" title="My Games" feature="My Games" plannedStage="Stage 8" requirement="FR-11" />
      </RequireStudent>
    </Suspense>
  );
}
