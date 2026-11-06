import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { getSiteUrl } from "@/config/env.public";
import { safeNextPath } from "@/domain/auth-rules";
import { ConfirmLinkForm } from "@/features/auth/confirm-link-form";
import { AuthHeading } from "@/features/auth/form-parts";
import { firstParam } from "@/features/auth/search-params";

export const metadata: Metadata = { title: "Confirm", robots: { index: false } };

/** Landing page for the links in confirmation and password-reset emails (supabase/templates). */
export default function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  return (
    <Suspense fallback={<LoadingBlock label="Reading your link…" rows={2} />}>
      <ConfirmContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ConfirmContent({ searchParams }: Pick<PageProps<"/auth/confirm">, "searchParams">) {
  const params = await searchParams;
  const tokenHash = firstParam(params.token_hash) ?? "";
  const rawType = firstParam(params.type);
  const type = rawType === "recovery" ? "recovery" : rawType === "email" || rawType === "signup" ? "email" : null;
  const next = safeNextPath(firstParam(params.next), getSiteUrl());

  if (!tokenHash || !type) {
    return (
      <>
        <AuthHeading title="This link is incomplete" intro="Open the newest email from Bronco Pickup and use its button." />
        <Notice tone="error" live={false}>
          <p>The link is missing information. If you copied it, make sure you copied all of it.</p>
        </Notice>
        <ButtonLink href="/sign-in" variant="secondary" className="mt-6">
          Go to sign-in
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      <AuthHeading
        title={type === "recovery" ? "Reset your password" : "Confirm your email"}
        intro={
          type === "recovery"
            ? "Continue to choose a new password for your account."
            : "One more step: confirm your @cpp.edu address to finish creating your account. You will be signed in."
        }
      />
      <ConfirmLinkForm tokenHash={tokenHash} type={type} next={next} />
    </>
  );
}
