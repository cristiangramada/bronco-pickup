import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { safeNextPath } from "@/domain/auth-rules";
import { ContinueTo } from "@/features/auth/continue";
import { AuthHeading, TextLink } from "@/features/auth/form-parts";
import { firstParam } from "@/features/auth/search-params";
import { SignInForm } from "@/features/auth/sign-in-form";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <AuthHeading title="Welcome back" intro="Sign in with your CPP email to host and join games." />
      <Suspense fallback={<LoadingBlock label="Loading sign-in…" rows={2} />}>
        <SignInContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SignInContent({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(firstParam(params.next));
  // Already signed in: continue to where the student was heading, as a full page load. This branch
  // also renders right after a successful sign-in (the action refreshes this page); a server redirect
  // there would race the form's own full load (see features/auth/continue.tsx).
  if ((await getViewer()).status !== "visitor") return <ContinueTo href={next} message="You're signed in" />;
  const registerHref = next === "/games" ? "/register" : `/register?next=${encodeURIComponent(next)}`;
  return (
    <>
      {firstParam(params.signed_out) ? (
        <Notice tone="success" className="mb-5">
          <p>You are signed out.</p>
        </Notice>
      ) : null}
      {firstParam(params.error) === "link" ? (
        <Notice tone="error" className="mb-5">
          <p>That email link has expired or was already used. Sign in with your password, or request a new email.</p>
        </Notice>
      ) : null}
      <SignInForm next={next} />
      <p className="mt-6 text-sm text-muted">
        New to Bronco Pickup? <TextLink href={registerHref}>Create an account</TextLink>
      </p>
      <p className="mt-2 text-sm text-muted">
        Just looking? <TextLink href="/games">Browse games as a visitor</TextLink>
      </p>
    </>
  );
}
