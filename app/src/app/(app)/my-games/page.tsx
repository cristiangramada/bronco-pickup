import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "My Games" };

export default function MyGamesPage() {
  return <UnavailableFeature eyebrow="Your schedule" title="My Games" feature="My Games" plannedStage="Stage 8" requirement="FR-11" />;
}
