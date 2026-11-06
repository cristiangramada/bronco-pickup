"use client";

import { useActionState } from "react";
import { LIMITS } from "@/domain/vocabulary";
import { signInHref } from "@/domain/auth-rules";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/feedback";
import { registerAction, resendConfirmationAction } from "./actions";
import { ELIGIBILITY_NOTE, FormError, TextLink, fieldError, previous } from "./form-parts";
import { ResendConfirmationForm } from "./resend-confirmation-form";

export function RegisterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(registerAction, null);

  if (state?.ok) {
    const email = previous(state, "email") ?? "";
    return (
      <div className="grid gap-5">
        <Notice tone="success" title="Check your email">
          <p>{state.message}</p>
          {email ? (
            <p className="mt-2">
              We sent it to <strong className="break-all">{email}</strong>. The link expires in one hour.
            </p>
          ) : null}
        </Notice>
        <ResendConfirmationForm email={email} next={next} action={resendConfirmationAction} />
        <p className="text-sm text-muted">
          Already confirmed? <TextLink href={signInHref(next)}>Sign in</TextLink>
        </p>
      </div>
    );
  }

  return (
    <>
      <FormError state={state} />
      <form action={action} noValidate aria-label="Create an account">
        <input type="hidden" name="next" value={next} />
        <TextField
          label="Display name"
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={LIMITS.displayName.max}
          defaultValue={previous(state, "displayName") ?? ""}
          help="Shown to other signed-in students on games you host or join."
          error={fieldError(state, "displayName")}
        />
        <TextField
          label="CPP email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={previous(state, "email") ?? ""}
          help={ELIGIBILITY_NOTE}
          error={fieldError(state, "email")}
        />
        <TextField
          label="Password"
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
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          maxLength={LIMITS.password.max}
          error={fieldError(state, "confirmPassword")}
        />
        <Button type="submit" variant="gold" className="mt-1 w-full" pending={pending} pendingLabel="Creating account…">
          Create account
        </Button>
      </form>
    </>
  );
}
