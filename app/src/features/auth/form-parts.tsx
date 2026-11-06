"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { FormResult } from "@/application/auth";
import { Notice } from "@/components/ui/feedback";

/** First error for a field, if any. */
export function fieldError(state: FormResult | null, name: string): string | undefined {
  return state && !state.ok ? state.fieldErrors?.[name]?.[0] : undefined;
}

/** Previously entered (non-secret) value, so a failed submit keeps what the student typed. */
export function previous(state: FormResult | null, name: string): string | undefined {
  return state?.values?.[name as keyof typeof state.values] as string | undefined;
}

/**
 * Form-level error summary. Announced as an alert and focused after a failed submit so keyboard and
 * screen-reader users land on it; field messages are linked to their inputs by FieldShell.
 */
export function FormError({ state, children }: { state: FormResult | null; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const message = state && !state.ok ? state.message : null;
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message, state]);
  if (!message) return null;
  return (
    <div ref={ref} tabIndex={-1} className="mb-5 focus:outline-none">
      <Notice tone="error" title="We couldn't do that">
        <p>{message}</p>
        {children}
      </Notice>
    </div>
  );
}

export function AuthHeading({ title, intro }: { title: string; intro: React.ReactNode }) {
  return (
    <>
      <h1 className="my-2.5 text-[clamp(2rem,3.5vw,3rem)] font-extrabold tracking-[-0.04em]">{title}</h1>
      <p className="mb-7 leading-relaxed text-muted">{intro}</p>
    </>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-bold text-brand underline underline-offset-2 hover:no-underline">
      {children}
    </Link>
  );
}

export const ELIGIBILITY_NOTE =
  "Only addresses ending in exactly @cpp.edu can register. This checks the address format and that you can open the inbox; it is not official university sign-in.";
