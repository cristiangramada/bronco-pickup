// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AppError } from "@/application/errors";
import { createAvatarProcessor } from "./avatar-image";

/** Real libvips decoding/encoding (no mocks): the processor is the trusted image boundary. */

const processor = createAvatarProcessor();

async function photo(format: "jpeg" | "png" | "webp", width = 800, height = 600): Promise<Uint8Array> {
  const base = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } });
  const withMeta = base.withExif({ IFD0: { Copyright: "SECRET-OWNER-NAME", ImageDescription: "SECRET-GPS-NOTE" } });
  const out = await (format === "jpeg" ? withMeta.jpeg() : format === "png" ? withMeta.png() : withMeta.webp()).toBuffer();
  return new Uint8Array(out);
}

async function expectRejected(promise: Promise<unknown>, message: RegExp) {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe("VALIDATION");
  expect((err as AppError).message).toMatch(message);
}

describe("createAvatarProcessor", () => {
  it.each(["jpeg", "png", "webp"] as const)("re-encodes %s to a 512×512 WebP and drops all metadata", async (format) => {
    const input = await photo(format);
    expect((await sharp(input).metadata()).exif).toBeDefined(); // the fixture really carries EXIF
    const out = await processor.toAvatarWebp(input);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([512, 512]);
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(Buffer.from(out).includes("SECRET")).toBe(false);
  });

  it("applies EXIF orientation before dropping it", async () => {
    // 40×20 landscape stored with orientation 6 (rotate 90°): left half red, right half blue.
    const raw = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#ff0000" } })
      .composite([{ input: { create: { width: 20, height: 20, channels: 3, background: "#0000ff" } }, left: 20, top: 0 }])
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const out = await processor.toAvatarWebp(new Uint8Array(raw));
    // After rotating 90° clockwise, red is on top and blue at the bottom.
    const { data } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const top = data.subarray(0, 3);
    const bottom = data.subarray(data.length - 3);
    expect(top[0]).toBeGreaterThan(200);
    expect(bottom[2]).toBeGreaterThan(200);
  });

  it("rejects SVG and other formats even when they claim to be images", async () => {
    await expectRejected(processor.toAvatarWebp(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")), /JPEG, PNG or WebP/);
    const gif = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#fff" } }).gif().toBuffer();
    await expectRejected(processor.toAvatarWebp(new Uint8Array(gif)), /JPEG, PNG or WebP/);
  });

  it("rejects a file whose bytes start like PNG but are not a decodable image", async () => {
    const fake = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode("<html>not an image</html>")]);
    await expectRejected(processor.toAvatarWebp(fake), /could not be read/);
  });

  it("rejects a truncated JPEG", async () => {
    const full = await photo("jpeg");
    await expectRejected(processor.toAvatarWebp(full.subarray(0, Math.floor(full.length / 2))), /could not be read/);
  });

  it("rejects tiny images and images too large to decode safely", async () => {
    await expectRejected(processor.toAvatarWebp(await photo("png", 8, 8)), /at least 16×16/);
    // 8000×8000 = 64 megapixels > 40 MP limit; a flat PNG this size is small on disk (bomb-style).
    const huge = await sharp({ create: { width: 8000, height: 8000, channels: 3, background: "#000" } }).png({ compressionLevel: 9 }).toBuffer();
    await expectRejected(processor.toAvatarWebp(new Uint8Array(huge)), /could not be read/);
  });

  it("keeps only the first frame of an animated WebP", async () => {
    const frame = (background: string) => sharp({ create: { width: 32, height: 32, channels: 3, background } }).png().toBuffer();
    const frames = await sharp([await frame("#00aa00"), await frame("#aa0000")], { join: { animated: true } }).webp({ loop: 0 }).toBuffer();
    expect((await sharp(frames, { animated: true }).metadata()).pages).toBe(2);
    const out = await processor.toAvatarWebp(new Uint8Array(frames));
    expect((await sharp(out, { animated: true }).metadata()).pages ?? 1).toBe(1);
  });
});
