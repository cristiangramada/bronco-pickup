import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { RequireStudent } from "@/components/layout/require-auth";
import { LoadingBlock } from "@/components/ui/feedback";
import { addCalendarDays, campusToday } from "@/domain/campus-local-time";
import type { GameFormValues } from "@/domain/game-rules";
import { GameForm } from "@/features/games/game-form";
import { requireSignedIn } from "@/server/session";

export const metadata: Metadata = { title: "Create a game" };

/**
 * FR-05. The request id is created here, once per page load, so every retry of this form (double
 * click, lost response) reaches create_game with the same id and can't publish twice.
 */
async function CreateGameContent() {
  const viewer = await requireSignedIn("/games/new");
  if (viewer.status !== "student") return null; // RequireStudent shows the D07 recovery panel.

  // Request-time values (after the session check, which already opted this render out of prerendering).
  const today = campusToday(new Date());
  const initial: GameFormValues = {
    title: "",
    sport: "",
    description: "",
    localDate: addCalendarDays(today, 1),
    localTime: "16:00",
    utcOffset: "",
    location: "",
    skillLevel: "intermediate",
    atmosphere: "casual",
    maxPlayers: "8",
  };
  return <GameForm mode="create" initial={initial} today={today} requestId={randomUUID()} />;
}

export default function CreateGamePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" rows={2} />}>
      <RequireStudent returnTo="/games/new">
        <PageHeader eyebrow="Be the organizer" title="Create a game" description="Set the plan. We will make it easy for other Broncos to find." />
        <CreateGameContent />
      </RequireStudent>
    </Suspense>
  );
}
