import type { Metadata } from "next";
import { Suspense } from "react";
import { loadGameForEdit } from "@/application/games";
import { PageHeader } from "@/components/layout/page-header";
import { RequireStudent } from "@/components/layout/require-auth";
import { ButtonLink } from "@/components/ui/button";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { createGameRepository } from "@/data/game-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { campusToday } from "@/domain/campus-local-time";
import { GameForm } from "@/features/games/game-form";
import { GameLoadError, GameNotFound } from "@/features/games/game-unavailable";
import { requireSignedIn } from "@/server/session";

export const metadata: Metadata = { title: "Edit game" };

/**
 * FR-06, organizer only. This page decides only what to show: anyone who isn't the organizer gets
 * no form. update_game checks ownership, start time and the version again on every save.
 */
export default function EditGamePage({ params }: PageProps<"/games/[id]/edit">) {
  return (
    <Suspense fallback={<LoadingBlock label="Loading the game…" rows={2} />}>
      <EditGuard params={params} />
    </Suspense>
  );
}

async function EditGuard({ params }: Pick<PageProps<"/games/[id]/edit">, "params">) {
  const { id } = await params;
  const returnTo = `/games/${encodeURIComponent(id)}/edit`;
  return (
    <RequireStudent returnTo={returnTo}>
      <EditContent id={id} returnTo={returnTo} />
    </RequireStudent>
  );
}

async function EditContent({ id, returnTo }: { id: string; returnTo: string }) {
  const viewer = await requireSignedIn(returnTo);
  if (viewer.status !== "student") return null;

  let access: Awaited<ReturnType<typeof loadGameForEdit>>;
  try {
    access = await loadGameForEdit(createGameRepository(await createServerDataClient()), id);
  } catch {
    access = { kind: "error", message: "Nothing was changed. Check your connection and try again." };
  }

  switch (access.kind) {
    case "not_found":
      return <GameNotFound />;
    case "error":
      return (
        <>
          <PageHeader eyebrow="Organizer" title="Edit game" />
          <GameLoadError retryHref={returnTo}>{access.message}</GameLoadError>
        </>
      );
    case "forbidden":
    case "started":
      return (
        <>
          <PageHeader eyebrow="Organizer" title="Edit game" />
          <Notice tone="error" title={access.kind === "forbidden" ? "Only the organizer can edit this game" : "This game has already started"} live={false}>
            <p>
              {access.kind === "forbidden"
                ? "You can view this game, but only the student who created it can change its details."
                : "Games can be edited only until they start. The details stay as they were."}
            </p>
          </Notice>
          <ButtonLink href={`/games/${access.game.id}`} variant="secondary" className="mt-6">
            Back to the game
          </ButtonLink>
        </>
      );
    case "editable":
      return (
        <>
          <PageHeader eyebrow="Organizer" title="Edit game" description={`Update the details of “${access.game.title}”. Players see the changes right away.`} />
          <GameForm
            mode="edit"
            initial={access.values}
            today={campusToday(new Date())}
            gameId={access.game.id}
            version={access.game.version}
            participantCount={access.game.participantCount}
          />
        </>
      );
  }
}
