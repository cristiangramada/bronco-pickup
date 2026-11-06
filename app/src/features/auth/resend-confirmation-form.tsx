"use client";

import { useActionState } from "react";
import type { FormResult } from "@/application/auth";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

type Action = (prev: FormResult | null, formData: FormData) => Promise<FormResult>;

/** "Send a new confirmation link" for an address that has not been confirmed yet. */
export function ResendConfirmationForm({ email, next, action: serverAction }: { email: string; next: string; action: Action }) {
  const [state, action, pending] = useActionState(serverAction, null);
  return (
    <form action={action} aria-label="Send a new confirmation link" className="grid gap-3">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      {state ? (
        <Notice tone={state.ok ? "success" : "error"}>
          <p>{state.message}</p>
        </Notice>
      ) : null}
      <Button type="submit" variant="secondary" pending={pending} pendingLabel="Sending…" disabled={!email}>
        Send a new confirmation link
      </Button>
    </form>
  );
}
