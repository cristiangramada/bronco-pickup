import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingBlock } from "@/components/ui/feedback";
import { AuthHeading } from "@/features/auth/form-parts";
import { ResetPasswordForm } from "@/features/auth/reset-password-form";
import { getViewer, hasRecoveryFor } from "@/server/session";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Choose a new password" intro="Set a new password for your account." />
      <Suspense fallback={<LoadingBlock label="Checking your reset link…" rows={2} />}>
        <ResetPasswordContent />
      </Suspense>
    </>
  );
}

/** Only usable right after opening a reset link (recovery session plus the recovery marker cookie). */
async function ResetPasswordContent() {
  const viewer = await getViewer();
  const locked = viewer.status === "visitor" || !(await hasRecoveryFor(viewer.userId));
  return <ResetPasswordForm locked={locked} />;
}
