import type { OwnProfile, ProfileRepository } from "@/application/profile";
import { AppError } from "@/application/errors";
import { readSkillMap, type ProfileEdit } from "@/domain/profile-rules";
import { SPORT_IDS, type Sport } from "@/domain/vocabulary";
import type { DataClient } from "./client";
import type { Database } from "./database.types";
import { toAppError } from "./errors";

/**
 * Supabase adapter for the profile use cases. Always used with the signed-in student's own client
 * (cookie session, publishable key), so the database decides: RLS limits reads and updates to the
 * caller's own row, column grants exclude id/role/timestamps, the validation trigger checks sports
 * and skills, and Storage policies limit avatar writes to the caller's folder.
 */

const BUCKET = "avatars";
const COLUMNS = "id, display_name, avatar_path, bio, preferred_sports, skill_levels, role, updated_at";

interface ProfileRow {
  id: string;
  display_name: string;
  avatar_path: string | null;
  bio: string;
  preferred_sports: string[];
  skill_levels: unknown;
  role: string;
  updated_at: string;
}

/** Only the student-editable columns (the database grants UPDATE on exactly these). */
type EditablePatch = Pick<Database["public"]["Tables"]["profiles"]["Update"], "display_name" | "bio" | "preferred_sports" | "skill_levels" | "avatar_path">;

export function toOwnProfile(row: ProfileRow): OwnProfile {
  const known = new Set<string>(SPORT_IDS);
  const preferredSports = row.preferred_sports.filter((s): s is Sport => known.has(s));
  return {
    id: row.id,
    displayName: row.display_name,
    avatarPath: row.avatar_path,
    bio: row.bio,
    preferredSports,
    skillLevels: readSkillMap(row.skill_levels, preferredSports),
    role: row.role === "administrator" ? "administrator" : "student",
    updatedAt: row.updated_at,
  };
}

/** Storage errors carry an HTTP status rather than a SQLSTATE. */
export function storageError(error: { message?: string; statusCode?: string; status?: number } | null): AppError {
  const status = Number(error?.statusCode ?? error?.status ?? 0);
  if (status === 401) return new AppError("UNAUTHENTICATED", "Your session has expired. Sign in again.");
  if (status === 403 || /row-level security|unauthorized|not allowed/i.test(error?.message ?? "")) {
    return new AppError("FORBIDDEN", "You can only change your own photo.");
  }
  if (status === 413 || /maximum allowed size|too large/i.test(error?.message ?? "")) {
    return new AppError("VALIDATION", "Choose an image of 2 MB or less.");
  }
  if (status === 0 || status >= 500) return new AppError("UNAVAILABLE", "Photo storage is unavailable right now. Try again shortly.");
  return new AppError("INTERNAL", "Something went wrong. Please try again.");
}

export function createProfileRepository(db: DataClient): ProfileRepository {
  async function update(userId: string, patch: EditablePatch): Promise<OwnProfile> {
    const { data, error, status } = await db.from("profiles").update(patch).eq("id", userId).select(COLUMNS).maybeSingle();
    if (error) throw toAppError(error, status);
    // RLS hides other students' rows, so "no row" means not the caller's (or not existing).
    if (!data) throw new AppError("NOT_FOUND", "Your profile could not be found. Reload the page and try again.");
    return toOwnProfile(data);
  }

  return {
    async getOwnProfile(userId) {
      const { data, error, status } = await db.from("profiles").select(COLUMNS).eq("id", userId).maybeSingle();
      if (error) throw toAppError(error, status);
      return data ? toOwnProfile(data) : null;
    },

    updateOwnProfile(userId, edit: ProfileEdit) {
      // Allowlist: only these columns are ever sent; id, role, email and timestamps never are.
      return update(userId, {
        display_name: edit.displayName,
        bio: edit.bio,
        preferred_sports: edit.preferredSports,
        skill_levels: edit.skillLevels,
      });
    },

    setAvatarPath(userId, path) {
      return update(userId, { avatar_path: path });
    },

    async putAvatarObject(path, webp) {
      const { error } = await db.storage.from(BUCKET).upload(path, webp, {
        contentType: "image/webp",
        upsert: false,
        // The object name is unique per upload, so it never changes once stored.
        cacheControl: "31536000",
      });
      if (error) throw storageError(error as never);
    },

    async removeAvatarObjects(paths) {
      if (paths.length === 0) return [];
      const { data, error } = await db.storage.from(BUCKET).remove(paths);
      if (error) throw storageError(error as never);
      return (data ?? []).map((o) => o.name);
    },

    async listAvatarObjects(userId) {
      const { data, error } = await db.storage.from(BUCKET).list(userId, { limit: 100 });
      if (error) throw storageError(error as never);
      return (data ?? []).filter((o) => o.id !== null).map((o) => `${userId}/${o.name}`);
    },
  };
}

/** Download one avatar object as the caller (Storage RLS: confirmed students only). */
export async function downloadAvatar(db: DataClient, path: string): Promise<Blob | null> {
  const { data, error } = await db.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  return data;
}
