import type { ReactNode } from "react";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { retryProfileAction } from "@/features/auth/actions";
import { SignOutForm } from "@/features/auth/sign-out-form";
import { requireSignedIn } from "@/server/session";
import { PageHeader } from "./page-header";

/*
 * Server-side route guards. They re-validate the session with Supabase Auth on every request
 * (the proxy redirect is only an early, optimistic check) and must be rendered inside <Suspense>
 * because they read cookies. Data access is still authorized again by the database.
 */

/** D07: signed in, but the profile could not be created. Dependent features stay blocked. */
export function ProfileRecovery({ returnTo }: { returnTo: string }) {
  return (
    <>
      <PageHeader eyebrow="Account" title="Finish setting up your account" />
      <Notice tone="error" title="We couldn't set up your profile" live={false}>
        <p>Your sign-in worked, but your player profile is missing. Games, profile editing and My Games stay locked until it exists.</p>
      </Notice>
      <div className="mt-6 flex flex-wrap gap-3">
        <form action={retryProfileAction}>
          <input type="hidden" name="returnTo" value={returnTo} />
          <Button type="submit">Try again</Button>
        </form>
        <SignOutForm className={buttonClasses("secondary")} />
      </div>
    </>
  );
}

/** Pages for any signed-in student (create game, My Games, profile, game room). */
export async function RequireStudent({ returnTo, children }: { returnTo: string; children: ReactNode }) {
  const viewer = await requireSignedIn(returnTo);
  if (viewer.status === "profile_missing") return <ProfileRecovery returnTo={returnTo} />;
  return <>{children}</>;
}

/** Administrator pages. The role comes from the RLS-protected profile row, never from the session metadata. */
export async function RequireAdministrator({ returnTo, children }: { returnTo: string; children: ReactNode }) {
  const viewer = await requireSignedIn(returnTo);
  if (viewer.status === "profile_missing") return <ProfileRecovery returnTo={returnTo} />;
  if (viewer.profile.role !== "administrator") {
    return (
      <>
        <PageHeader eyebrow="Administrator" title="You don't have access to this page" />
        <Notice tone="error" title="Administrators only" live={false}>
          <p>This page is for Bronco Pickup administrators. Your account is a student account.</p>
        </Notice>
        <ButtonLink href="/games" variant="secondary" className="mt-6">
          Back to Discover
        </ButtonLink>
      </>
    );
  }
  return <>{children}</>;
}
