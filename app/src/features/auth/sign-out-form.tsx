"use client";

import { useRef, useState, type FormEvent } from "react";
import { signOutAction, signOutNowAction } from "./actions";
import { SIGNED_OUT_PATH } from "@/domain/auth-rules";
import { fullLoad } from "@/lib/full-load";

/**
 * Sign-out button. Before hydration it's a plain form POST to signOutAction (clears the session and
 * redirects). Once hydrated, it signs out, then loads the sign-in page as a full page, so none of
 * the account's pages stay mounted in the tab (see continue.tsx).
 */
export function SignOutForm({ className }: { className: string }) {
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (started.current) return;
    started.current = true;
    setBusy(true);
    try {
      await signOutNowAction();
    } catch {
      // Response lost: the sign-in page re-checks the session on the server either way.
    }
    fullLoad.assign(SIGNED_OUT_PATH);
  }

  return (
    <form action={signOutAction} onSubmit={onSubmit}>
      <button type="submit" className={className} disabled={busy} aria-busy={busy || undefined}>
        {busy ? "Signing out…" : "Sign out"}
      </button>
    </form>
  );
}
