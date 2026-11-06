import type { Metadata } from "next";
import { UnavailableFeature } from "@/components/layout/unavailable";

export const metadata: Metadata = { title: "Reports", robots: { index: false } };

export default function AdminReportsPage() {
  return (
    <UnavailableFeature
      eyebrow="Administrator"
      title="Reports"
      feature="Content reporting and moderation"
      plannedStage="the final project, after the Assignment 2 release"
      requirement="FR-12"
    />
  );
}
