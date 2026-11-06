"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { FormResult } from "@/application/auth";
import { removeAvatar, replaceAvatar, saveProfile, type AvatarDeps } from "@/application/profile";
import { createAvatarProcessor } from "@/data/avatar-image";
import { createProfileRepository } from "@/data/profile-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { SPORT_IDS } from "@/domain/vocabulary";
import { skillFieldName } from "@/domain/profile-rules";
import { getViewer } from "@/server/session";

/**
 * Profile Server Actions (FR-02). Same-origin POSTs only (Next.js checks Origin against Host). Each
 * action re-validates the session and uses the caller's own cookie client, so the database applies
 * RLS, column grants and Storage policies as that student. No action accepts a user id, role or
 * email from the form.
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function signedInStudent(): Promise<{ userId: string } | FormResult> {
  const viewer = await getViewer();
  if (viewer.status === "visitor") return { ok: false, message: "Your session has ended. Sign in again to save changes.", code: "UNAUTHENTICATED" };
  if (viewer.status === "profile_missing") {
    return { ok: false, message: "Your profile isn't set up yet. Reload the page and choose Try again.", code: "FORBIDDEN" };
  }
  return { userId: viewer.userId };
}

async function deps(): Promise<AvatarDeps> {
  return {
    repo: createProfileRepository(await createServerDataClient()),
    processor: createAvatarProcessor(),
    newObjectId: randomUUID,
    onCleanupFailure: (detail) => console.warn(`[profile] avatar cleanup: ${detail}`),
  };
}

function unavailable(): FormResult {
  return { ok: false, message: "Profiles are unavailable right now. Try again shortly.", code: "UNAVAILABLE" };
}

export async function saveProfileAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const who = await signedInStudent();
  if (!("userId" in who)) return who;
  const skills: Record<string, string> = {};
  for (const sport of SPORT_IDS) {
    const level = text(formData, skillFieldName(sport));
    if (level) skills[sport] = level;
  }
  let result: FormResult;
  try {
    const { repo } = await deps();
    result = await saveProfile(repo, who.userId, {
      displayName: text(formData, "displayName"),
      bio: text(formData, "bio"),
      sports: formData.getAll("sports").filter((v): v is string => typeof v === "string"),
      skills,
    });
  } catch {
    return unavailable();
  }
  // Re-render the shell (sidebar name) and this page from the database.
  if (result.ok) refresh();
  return result;
}

export async function uploadAvatarAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const who = await signedInStudent();
  if (!("userId" in who)) return who;
  const entry = formData.get("avatar");
  const file = entry instanceof File && entry.size > 0 ? { size: entry.size, bytes: async () => new Uint8Array(await entry.arrayBuffer()) } : null;
  let result: FormResult;
  try {
    result = await replaceAvatar(await deps(), who.userId, file);
  } catch {
    return unavailable();
  }
  if (result.ok) refresh();
  return result;
}

export async function removeAvatarAction(): Promise<FormResult> {
  const who = await signedInStudent();
  if (!("userId" in who)) return who;
  let result: FormResult;
  try {
    result = await removeAvatar(await deps(), who.userId);
  } catch {
    return unavailable();
  }
  if (result.ok) refresh();
  return result;
}
