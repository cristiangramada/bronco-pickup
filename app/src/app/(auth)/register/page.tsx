import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoadingBlock } from "@/components/ui/feedback";
import { safeNextPath, signInHref } from "@/domain/auth-rules";
import { AuthHeading, TextLink } from "@/features/auth/form-parts";
import { RegisterForm } from "@/features/auth/register-form";
import { firstParam } from "@/features/auth/search-params";
import { getViewer } from "@/server/session";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <>
      <AuthHeading title="Create your account" intro="Join with your Cal Poly Pomona email to host and join games." />
      <Suspense fallback={<LoadingBlock label="Loading registration…" rows={3} />}>
        <RegisterContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function RegisterContent({ searchParams }: Pick<PageProps<"/register">, "searchParams">) {
  const next = safeNextPath(firstParam((await searchParams).next));
  if ((await getViewer()).status !== "visitor") redirect(next);
  return (
    <>
      <RegisterForm next={next} />
      <p className="mt-6 text-sm text-muted">
        Already have an account? <TextLink href={signInHref(next)}>Sign in</TextLink>
      </p>
    </>
  );
}
