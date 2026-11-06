import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireStudent } from "@/components/layout/require-auth";
import { UnavailableFeature } from "@/components/layout/unavailable";
import { LoadingBlock } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Edit game" };

/** Sign-in is checked here; organizer ownership is enforced by update_game and checked in the page in Stage 5. */
export default function EditGamePage({ params }: PageProps<"/games/[id]/edit">) {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <EditGuard params={params} />
    </Suspense>
  );
}

async function EditGuard({ params }: Pick<PageProps<"/games/[id]/edit">, "params">) {
  const { id } = await params;
  return (
    <RequireStudent returnTo={`/games/${encodeURIComponent(id)}/edit`}>
      <UnavailableFeature eyebrow="Organizer" title="Edit game" feature="Game editing" plannedStage="Stage 5" requirement="FR-06" />
    </RequireStudent>
  );
}
