"use client";

import { useEffect } from "react";
import type { FormResult } from "@/application/auth";
import { Notice } from "@/components/ui/feedback";
import { fullLoad } from "@/lib/full-load";

/*
 * After the signed-in account changes (sign-in, email link, sign-out), the next page is loaded as a
 * full page, never a client navigation. With Cache Components, Next.js keeps visited pages mounted
 * but hidden (React Activity), so a client navigation would leave the previous account's pages
 * (My Games, profile) in the document.
 */

/** Only local paths (defence in depth: the server already ran safeNextPath). */
export function isLocalPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
}

/** The path to continue to after a successful account change, loaded in full once rendered. */
export function useContinueAfterAccountChange(state: FormResult | null): string | null {
  const target = state?.ok && state.continueTo && isLocalPath(state.continueTo) ? state.continueTo : null;
  useEffect(() => {
    if (target) fullLoad.assign(target);
  }, [target, state]);
  return target;
}

/** Continue to `href` with a full page load as soon as this renders (e.g. already signed in). */
export function ContinueTo({ href, message }: { href: string; message: string }) {
  const target = isLocalPath(href) ? href : "/games";
  useEffect(() => {
    fullLoad.assign(target);
  }, [target]);
  return <ContinueNotice message={message} href={target} />;
}

/** Shown while the next page loads; its plain link also works without JavaScript. */
export function ContinueNotice({ message, href }: { message: string; href: string }) {
  return (
    <Notice tone="success" title={message}>
      <p>
        Taking you there now.{" "}
        <a href={href} className="font-bold underline underline-offset-2">
          Continue
        </a>
      </p>
    </Notice>
  );
}
