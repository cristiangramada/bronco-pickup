"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { confirmEmailLinkAction } from "./actions";
import { ContinueNotice, useContinueAfterAccountChange } from "./continue";
import { FormError, TextLink } from "./form-parts";

/**
 * Second step of an email link. The link itself (a GET) changes nothing; this button does the
 * one-time verification, so mail scanners that open links ahead of the student can't use it up.
 */
export function ConfirmLinkForm({ tokenHash, type, next }: { tokenHash: string; type: "email" | "recovery"; next: string }) {
  const [state, action, pending] = useActionState(confirmEmailLinkAction, null);
  const continueTo = useContinueAfterAccountChange(state);
  if (continueTo) return <ContinueNotice message={type === "recovery" ? "Link confirmed" : "Email confirmed"} href={continueTo} />;
  return (
    <>
      <FormError state={state}>
        <p className="mt-2">
          {type === "recovery" ? (
            <TextLink href="/forgot-password">Request a new reset link</TextLink>
          ) : (
            <>
              <TextLink href="/sign-in">Sign in</TextLink> to send a new confirmation link.
            </>
          )}
        </p>
      </FormError>
      <form action={action} aria-label={type === "recovery" ? "Continue to reset your password" : "Confirm your email address"}>
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <Button type="submit" variant="gold" className="w-full" pending={pending} pendingLabel={type === "recovery" ? "Checking link…" : "Confirming…"}>
          {type === "recovery" ? "Continue to reset password" : "Confirm my email"}
        </Button>
      </form>
    </>
  );
}
