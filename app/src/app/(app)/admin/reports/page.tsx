import type { Metadata } from "next";
import { Suspense } from "react";
import { AppError } from "@/application/errors";
import { PageHeader } from "@/components/layout/page-header";
import { RequireAdministrator } from "@/components/layout/require-auth";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { createModerationRepository } from "@/data/moderation-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { ModerationQueue } from "@/features/moderation/moderation-queue";

export const metadata: Metadata = { title: "Reports", robots: { index: false } };

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Checking your account…" />}>
      <RequireAdministrator returnTo="/admin/reports">
        <PageHeader
          eyebrow="Administrator"
          title="Reports"
          description="Reports from students about games and messages. Only administrators see this page."
        />
        <Suspense fallback={<LoadingBlock label="Loading reports…" rows={3} />}>
          <AdminReports />
        </Suspense>
      </RequireAdministrator>
    </Suspense>
  );
}

async function AdminReports() {
  let reports;
  let error: unknown = null;
  try {
    reports = await createModerationRepository(await createServerDataClient()).listReports("pending");
  } catch (caught) {
    error = caught;
  }
  if (error) return <Notice tone="error" title="Reports couldn’t be loaded"><p>{error instanceof AppError ? error.message : "Try again shortly."}</p></Notice>;
  return <ModerationQueue initialReports={reports ?? []} />;
}
