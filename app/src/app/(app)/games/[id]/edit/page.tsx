import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "Edit game" };

export default function EditGamePage() {
  return <UnavailableFeature eyebrow="Organizer" title="Edit game" feature="Game editing" plannedStage="Stage 5" requirement="FR-06" />;
}
