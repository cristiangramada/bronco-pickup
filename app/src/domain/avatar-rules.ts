/**
 * Avatar rules (D06). Uploads: JPEG, PNG or WebP, at most 2 MiB, identified by their actual bytes
 * (the declared type and file name are not trusted; SVG and everything else are rejected). Stored
 * form: a re-encoded, metadata-free square WebP at "<owner id>/<uuid>.webp" (see the profile_avatars
 * migration, which enforces the same name pattern).
 */

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_ACCEPT = "image/jpeg,image/png,image/webp";
/** Output edge length in pixels. */
export const AVATAR_OUTPUT_SIZE = 512;
/** Refuse decoding anything larger than this (decompression-bomb guard). */
export const AVATAR_MAX_INPUT_PIXELS = 40_000_000;
export const AVATAR_MIN_EDGE = 16;

export type AvatarFormat = "jpeg" | "png" | "webp";

export const AVATAR_TYPE_MESSAGE = "Choose a JPEG, PNG or WebP image.";
export const AVATAR_SIZE_MESSAGE = "Choose an image of 2 MB or less.";

/** Detect the format from magic bytes only. */
export function sniffImageFormat(bytes: Uint8Array): AvatarFormat | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return "png";
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
  ) {
    return "webp";
  }
  return null;
}

/** Size check before any decoding. */
export function avatarSizeProblem(size: number): string | null {
  if (size <= 0) return "Choose an image file.";
  if (size > AVATAR_MAX_BYTES) return AVATAR_SIZE_MESSAGE;
  return null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const AVATAR_PATH = new RegExp(`^(${UUID})/(${UUID})\\.webp$`);

export function avatarObjectPath(userId: string, objectId: string): string {
  return `${userId}/${objectId}.webp`;
}

export function isAvatarPath(path: string): boolean {
  return AVATAR_PATH.test(path);
}

export function isOwnAvatarPath(userId: string, path: string): boolean {
  const match = AVATAR_PATH.exec(path);
  return match !== null && match[1] === userId;
}

/**
 * Same-origin URL that serves an avatar to signed-in students only (src/app/api/avatars). The path
 * names an immutable object, so the URL changes whenever the student replaces their photo.
 */
export function avatarSrc(path: string | null | undefined): string | null {
  return path && isAvatarPath(path) ? `/api/avatars/${path}` : null;
}
