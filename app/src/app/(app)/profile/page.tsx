import type { Metadata } from "next";
import { Suspense } from "react";
import type { OwnProfile } from "@/application/profile";
import { PageHeader } from "@/components/layout/page-header";
import { RequireStudent } from "@/components/layout/require-auth";
import { ButtonLink } from "@/components/ui/button";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { createProfileRepository } from "@/data/profile-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { AvatarCard } from "@/features/profile/avatar-card";
import { ProfileForm } from "@/features/profile/profile-form";
import { requireSignedIn } from "@/server/session";

export const metadata: Metadata = { title: "Profile" };

/** The signed-in student's own full profile, read through RLS as that student. */
async function ProfileContent() {
  const viewer = await requireSignedIn("/profile");
  if (viewer.status !== "student") return null; // RequireStudent already shows the D07 recovery panel.

  let profile: OwnProfile | null = null;
  try {
    profile = await createProfileRepository(await createServerDataClient()).getOwnProfile(viewer.userId);
  } catch {
    profile = null;
  }
  if (!profile) {
    return (
      <>
        <Notice tone="error" title="We couldn't load your profile" live={false}>
          <p>Nothing was changed. Check your connection and try again.</p>
        </Notice>
        <ButtonLink href="/profile" variant="secondary" className="mt-6">
          Try again
        </ButtonLink>
      </>
    );
  }

  return (
    <div className="grid items-start gap-[22px] lg:grid-cols-[300px_minmax(0,1fr)]">
      <AvatarCard
        displayName={profile.displayName}
        avatarPath={profile.avatarPath}
        email={viewer.email}
        isAdministrator={profile.role === "administrator"}
      />
      <ProfileForm profile={profile} />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading your profile…" rows={2} />}>
      <RequireStudent returnTo="/profile">
        <PageHeader eyebrow="Student profile" title="Your player card" description="Help organizers and teammates know who is joining." />
        <ProfileContent />
      </RequireStudent>
    </Suspense>
  );
}
