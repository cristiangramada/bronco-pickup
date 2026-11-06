import type { Metadata } from "next";
import { Suspense } from "react";
import { RequireAdministrator } from "@/components/layout/require-auth";
import { UnavailableFeature } from "@/components/layout/unavailable";
import { LoadingBlock } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Reports", robots: { index: false } };

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RequireAdministrator returnTo="/admin/reports">
        <UnavailableFeature
          eyebrow="Administrator"
          title="Reports"
          feature="Content reporting and moderation"
          plannedStage="the final project, after the Assignment 2 release"
          requirement="FR-12"
        />
      </RequireAdministrator>
    </Suspense>
  );
}
