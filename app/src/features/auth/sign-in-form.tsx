"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { resendConfirmationAction, signInAction } from "./actions";
import { FormError, TextLink, fieldError, previous } from "./form-parts";
import { ContinueNotice, useContinueAfterAccountChange } from "./continue";
import { ResendConfirmationForm } from "./resend-confirmation-form";

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signInAction, null);
  const email = previous(state, "email") ?? "";
  const needsConfirmation = Boolean(state && !state.ok && state.code === "FORBIDDEN" && /confirm/i.test(state.message));
  const continueTo = useContinueAfterAccountChange(state);
  if (continueTo) return <ContinueNotice message="You're signed in" href={continueTo} />;
  return (
    <>
      <FormError state={state} />
      <form action={action} noValidate aria-label="Sign in">
        <input type="hidden" name="next" value={next} />
        <TextField
          label="CPP email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={email}
          error={fieldError(state, "email")}
        />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required error={fieldError(state, "password")} />
        <p className="-mt-1 mb-5 text-sm">
          <TextLink href="/forgot-password">Forgot password?</TextLink>
        </p>
        <Button type="submit" variant="gold" className="w-full" pending={pending} pendingLabel="Signing in…">
          Sign in
        </Button>
      </form>
      {needsConfirmation ? (
        <div className="mt-6">
          <ResendConfirmationForm email={email} next={next} action={resendConfirmationAction} />
        </div>
      ) : null}
    </>
  );
}
