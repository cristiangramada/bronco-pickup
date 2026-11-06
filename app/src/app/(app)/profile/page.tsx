import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireStudent } from "@/components/layout/require-auth";
import { UnavailableFeature } from "@/components/layout/unavailable";
import { LoadingBlock } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RequireStudent returnTo="/profile">
        <UnavailableFeature eyebrow="Your player card" title="Profile" feature="Profile editing" plannedStage="Stage 4" requirement="FR-02" />
      </RequireStudent>
    </Suspense>
  );
}
