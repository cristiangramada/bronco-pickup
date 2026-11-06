import type { FormResult } from "./auth";
import { AppError } from "./errors";
import { avatarObjectPath, avatarSizeProblem, isOwnAvatarPath, sniffImageFormat, AVATAR_TYPE_MESSAGE } from "@/domain/avatar-rules";
import { parseProfileEdit, type ProfileEdit, type ProfileEditInput, type SkillMap } from "@/domain/profile-rules";
import type { Sport } from "@/domain/vocabulary";

/**
 * Profile use cases (FR-02, D06). They depend only on the ports below: the Supabase adapter
 * (src/data/profile-repository.ts) runs every call as the signed-in student under RLS, and the image
 * adapter (src/data/avatar-image.ts) decodes and re-encodes uploads. The caller's id always comes
 * from the validated session, never from form input.
 */

/** The student's own full profile. Private: never shown to other students. */
export interface OwnProfile {
  id: string;
  displayName: string;
  avatarPath: string | null;
  bio: string;
  preferredSports: Sport[];
  skillLevels: SkillMap;
  role: "student" | "administrator";
  updatedAt: string;
}

export interface ProfileRepository {
  /** Own row through RLS; null when it does not exist (or is not the caller's). */
  getOwnProfile(userId: string): Promise<OwnProfile | null>;
  /** Updates only the editable fields. Throws AppError; NOT_FOUND when no row was updated. */
  updateOwnProfile(userId: string, edit: ProfileEdit): Promise<OwnProfile>;
  setAvatarPath(userId: string, path: string | null): Promise<OwnProfile>;
  /** Stores a new, immutable avatar object (never overwrites). */
  putAvatarObject(path: string, webp: Uint8Array): Promise<void>;
  /** Best-effort deletion in the caller's own folder; returns the paths actually removed. */
  removeAvatarObjects(paths: string[]): Promise<string[]>;
  /** Object paths currently in the caller's own folder. */
  listAvatarObjects(userId: string): Promise<string[]>;
}

export interface AvatarProcessor {
  /**
   * Decode the image, check it is a supported, sensible image, and re-encode it as a square,
   * metadata-free WebP. Throws AppError("VALIDATION") for anything it cannot safely decode.
   */
  toAvatarWebp(bytes: Uint8Array): Promise<Uint8Array>;
}

export interface UploadedFile {
  size: number;
  bytes: () => Promise<Uint8Array>;
}

function failure(err: unknown, values?: Record<string, string>): FormResult {
  if (err instanceof AppError) return { ok: false, message: err.message, fieldErrors: err.fieldErrors, values, code: err.code };
  return { ok: false, message: "Something went wrong. Please try again.", values, code: "INTERNAL" };
}

function invalidAvatar(message: string): FormResult {
  return { ok: false, message, fieldErrors: { avatar: [message] }, code: "VALIDATION" };
}

function echo(input: ProfileEditInput): Record<string, string> {
  const values: Record<string, string> = { displayName: input.displayName, bio: input.bio, sports: input.sports.join(",") };
  for (const [sport, level] of Object.entries(input.skills)) values[`skill_${sport}`] = level;
  return values;
}

export async function saveProfile(repo: ProfileRepository, userId: string, input: ProfileEditInput): Promise<FormResult> {
  const parsed = parseProfileEdit(input);
  if (!parsed.ok) {
    return { ok: false, message: "Some details need attention.", fieldErrors: parsed.fieldErrors, values: echo(input), code: "VALIDATION" };
  }
  try {
    await repo.updateOwnProfile(userId, parsed.value);
  } catch (err) {
    return failure(err, echo(input));
  }
  return { ok: true, message: "Profile saved." };
}

export interface AvatarDeps {
  repo: ProfileRepository;
  processor: AvatarProcessor;
  newObjectId: () => string;
  /** Called when a cleanup step fails after the main change succeeded (logged, never shown). */
  onCleanupFailure?: (detail: string) => void;
}

/**
 * Replace (or add) the caller's avatar:
 *  1. size and magic-byte checks, then decode + re-encode (nothing unprocessed is ever stored);
 *  2. clear leftovers from earlier failed attempts, so the folder never fills up;
 *  3. store the new object, then point the profile at it;
 *  4. delete the previous object.
 * If step 3's profile update fails, the new object is removed again and the old avatar stays.
 */
export async function replaceAvatar(deps: AvatarDeps, userId: string, file: UploadedFile | null): Promise<FormResult> {
  const { repo, processor } = deps;
  const sizeProblem = avatarSizeProblem(file?.size ?? 0);
  if (!file || sizeProblem) return invalidAvatar(sizeProblem ?? "Choose an image file.");

  let webp: Uint8Array;
  try {
    const bytes = await file.bytes();
    // Size is re-checked on the actual bytes: the declared size is client-supplied.
    const actualProblem = avatarSizeProblem(bytes.byteLength);
    if (actualProblem) return invalidAvatar(actualProblem);
    if (!sniffImageFormat(bytes)) return invalidAvatar(AVATAR_TYPE_MESSAGE);
    webp = await processor.toAvatarWebp(bytes);
  } catch (err) {
    if (err instanceof AppError && err.code === "VALIDATION") return invalidAvatar(err.message);
    return failure(err);
  }

  let current: OwnProfile | null;
  try {
    current = await repo.getOwnProfile(userId);
  } catch (err) {
    return failure(err);
  }
  if (!current) return { ok: false, message: "Your profile could not be loaded. Reload the page and try again.", code: "NOT_FOUND" };
  const previous = current.avatarPath;

  // Leftovers (an upload whose profile update failed and whose cleanup also failed).
  try {
    const leftovers = (await repo.listAvatarObjects(userId)).filter((p) => p !== previous);
    if (leftovers.length > 0) await repo.removeAvatarObjects(leftovers);
  } catch {
    deps.onCleanupFailure?.("could not list or clear leftover avatar objects");
  }

  const path = avatarObjectPath(userId, deps.newObjectId());
  try {
    await repo.putAvatarObject(path, webp);
  } catch (err) {
    return failure(err);
  }

  try {
    await repo.setAvatarPath(userId, path);
  } catch (err) {
    try {
      await repo.removeAvatarObjects([path]);
    } catch {
      deps.onCleanupFailure?.("could not remove an avatar object after a failed profile update");
    }
    const result = failure(err);
    return { ...result, message: `Your photo was not saved. ${result.ok ? "" : result.message}`.trim() };
  }

  if (previous && previous !== path && isOwnAvatarPath(userId, previous)) {
    try {
      await repo.removeAvatarObjects([previous]);
    } catch {
      deps.onCleanupFailure?.("could not delete the previous avatar object");
    }
  }
  return { ok: true, message: previous ? "Photo replaced." : "Photo added." };
}

/** Remove the caller's avatar: clear the profile reference first, then delete the object. */
export async function removeAvatar(deps: Pick<AvatarDeps, "repo" | "onCleanupFailure">, userId: string): Promise<FormResult> {
  const { repo } = deps;
  let current: OwnProfile | null;
  try {
    current = await repo.getOwnProfile(userId);
  } catch (err) {
    return failure(err);
  }
  if (!current) return { ok: false, message: "Your profile could not be loaded. Reload the page and try again.", code: "NOT_FOUND" };
  if (!current.avatarPath) return { ok: true, message: "You don't have a photo. Your initials are shown instead." };
  const previous = current.avatarPath;
  try {
    await repo.setAvatarPath(userId, null);
  } catch (err) {
    return failure(err);
  }
  try {
    await repo.removeAvatarObjects([previous]);
  } catch {
    deps.onCleanupFailure?.("could not delete a removed avatar object");
  }
  return { ok: true, message: "Photo removed. Your initials are shown instead." };
}
