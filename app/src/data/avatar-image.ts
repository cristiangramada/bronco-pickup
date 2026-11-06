import "server-only";
import sharp, { type Metadata } from "sharp";
import type { AvatarProcessor } from "@/application/profile";
import { AppError } from "@/application/errors";
import {
  AVATAR_MAX_INPUT_PIXELS,
  AVATAR_MIN_EDGE,
  AVATAR_OUTPUT_SIZE,
  AVATAR_TYPE_MESSAGE,
  sniffImageFormat,
} from "@/domain/avatar-rules";

/**
 * Server-side avatar processing (D06). The bytes are decoded by libvips (sharp), which must agree
 * with the magic-byte check on the format; anything it cannot fully decode is rejected. The output
 * is always a new 512×512 WebP: EXIF orientation is applied, then all metadata (EXIF, GPS, XMP,
 * ICC, comments) is dropped because sharp writes none unless asked. Only the first frame of an
 * animated image is kept.
 */
export function createAvatarProcessor(): AvatarProcessor {
  return {
    async toAvatarWebp(bytes) {
      const sniffed = sniffImageFormat(bytes);
      if (!sniffed) throw new AppError("VALIDATION", AVATAR_TYPE_MESSAGE);

      const unreadable = new AppError("VALIDATION", "This image could not be read. Try a different JPEG, PNG or WebP file.");
      let meta: Metadata;
      try {
        meta = await sharp(bytes, { limitInputPixels: AVATAR_MAX_INPUT_PIXELS, failOn: "error" }).metadata();
      } catch {
        throw unreadable;
      }
      if (meta.format !== sniffed) throw new AppError("VALIDATION", AVATAR_TYPE_MESSAGE);
      if (!meta.width || !meta.height || meta.width < AVATAR_MIN_EDGE || meta.height < AVATAR_MIN_EDGE) {
        throw new AppError("VALIDATION", `Choose an image at least ${AVATAR_MIN_EDGE}×${AVATAR_MIN_EDGE} pixels.`);
      }

      try {
        const out = await sharp(bytes, { limitInputPixels: AVATAR_MAX_INPUT_PIXELS, failOn: "error", animated: false })
          .rotate() // apply EXIF orientation before the metadata is dropped
          .resize(AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE, { fit: "cover", position: "attention" })
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
        return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
      } catch {
        throw unreadable;
      }
    },
  };
}
