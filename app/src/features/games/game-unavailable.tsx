import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

/** Missing, removed and malformed game ids all look the same (D05, contracts: shared NOT_FOUND). */
export function GameNotFound() {
  return (
    <>
      <PageHeader eyebrow="Game" title="This game isn't available" />
      <Notice tone="warning" title="We couldn't find this game" live={false}>
        <p>The link may be wrong, or the game is no longer available.</p>
      </Notice>
      <ButtonLink href="/games" variant="secondary" className="mt-6">
        Back to Discover
      </ButtonLink>
    </>
  );
}

export function GameLoadError({ retryHref, children }: { retryHref: string; children?: ReactNode }) {
  return (
    <>
      <Notice tone="error" title="We couldn't load this game" live={false}>
        <p>{children ?? "Nothing was changed. Check your connection and try again."}</p>
      </Notice>
      <ButtonLink href={retryHref} variant="secondary" className="mt-6">
        Try again
      </ButtonLink>
    </>
  );
}
