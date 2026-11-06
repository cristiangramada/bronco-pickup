"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/feedback";
import { forgotPasswordAction } from "./actions";
import { FormError, fieldError, previous } from "./form-parts";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, null);
  if (state?.ok) {
    return (
      <Notice tone="success" title="Check your email">
        <p>{state.message}</p>
      </Notice>
    );
  }
  return (
    <>
      <FormError state={state} />
      <form action={action} noValidate aria-label="Request a password reset link">
        <TextField
          label="CPP email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={previous(state, "email") ?? ""}
          error={fieldError(state, "email")}
        />
        <Button type="submit" variant="gold" className="w-full" pending={pending} pendingLabel="Sending…">
          Email me a reset link
        </Button>
      </form>
    </>
  );
}
