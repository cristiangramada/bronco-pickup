"use client";

import { useActionState } from "react";
import { LIMITS } from "@/domain/vocabulary";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/feedback";
import { resetPasswordAction } from "./actions";
import { FormError, TextLink, fieldError } from "./form-parts";

/**
 * `locked`: no fresh recovery link in this browser. The component stays mounted either way, so the
 * success message survives the server re-render that follows the action (which clears the marker).
 */
export function ResetPasswordForm({ locked }: { locked: boolean }) {
  const [state, action, pending] = useActionState(resetPasswordAction, null);
  if (state?.ok) {
    return (
      <div className="grid gap-5">
        <Notice tone="success" title="Password changed">
          <p>{state.message} You are signed in.</p>
        </Notice>
        <ButtonLink href="/games">Continue to Discover</ButtonLink>
      </div>
    );
  }
  if (locked) {
    return (
      <div className="grid gap-5">
        <Notice tone="warning" title="Open the link from your email first" live={false}>
          <p>For your security, this page works only for 15 minutes after you open a password reset link, in the same browser.</p>
        </Notice>
        <ButtonLink href="/forgot-password">Request a reset link</ButtonLink>
      </div>
    );
  }
  return (
    <>
      <FormError state={state}>
        {state && !state.ok && state.code === "UNAUTHENTICATED" ? (
          <p className="mt-2">
            <TextLink href="/forgot-password">Request a new link</TextLink>
          </p>
        ) : null}
      </FormError>
      <form action={action} noValidate aria-label="Choose a new password">
        <TextField
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={LIMITS.password.min}
          maxLength={LIMITS.password.max}
          help={`${LIMITS.password.min}–${LIMITS.password.max} characters.`}
          error={fieldError(state, "password")}
        />
        <TextField
          label="Confirm new password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          maxLength={LIMITS.password.max}
          error={fieldError(state, "confirmPassword")}
        />
        <Button type="submit" variant="gold" className="w-full" pending={pending} pendingLabel="Saving…">
          Save new password
        </Button>
      </form>
    </>
  );
}
