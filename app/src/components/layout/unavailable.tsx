import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "./page-header";

/**
 * Honest placeholder for routes whose functionality is not built yet. It never shows a working
 * form or fake save; it states what is unavailable and when it is planned.
 */
export function UnavailableFeature({
  title,
  eyebrow,
  feature,
  plannedStage,
  requirement,
  children,
}: {
  title: string;
  eyebrow?: string;
  feature: string;
  plannedStage: string;
  requirement: string;
  children?: ReactNode;
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} />
      <Notice tone="warning" title={`${feature} is not available yet`} live={false}>
        <p>
          This page is part of the app layout, but it does not connect to accounts or saved data yet. It is planned for {plannedStage} (
          {requirement}). Nothing on this page is saved.
        </p>
      </Notice>
      {children ? <div className="mt-6">{children}</div> : null}
      <div className="mt-6">
        <ButtonLink href="/games" variant="secondary">
          Back to Discover
        </ButtonLink>
      </div>
    </>
  );
}
