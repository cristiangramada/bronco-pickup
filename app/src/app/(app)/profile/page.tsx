import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <UnavailableFeature eyebrow="Your player card" title="Profile" feature="Student profiles" plannedStage="Stage 4 (requires sign-in from Stage 3)" requirement="FR-02" />
  );
}
