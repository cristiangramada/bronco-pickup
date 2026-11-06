import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, avatarObjectPath, avatarSizeProblem, avatarSrc, isAvatarPath, isOwnAvatarPath, sniffImageFormat } from "./avatar-rules";

const UID = "0b1e8a4c-7d2f-4c3a-9e5b-1a2b3c4d5e6f";
const OBJ = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);

describe("sniffImageFormat", () => {
  it("recognises JPEG, PNG and WebP by their magic bytes", () => {
    expect(sniffImageFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffImageFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("png");
    expect(sniffImageFormat(ascii("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
  });

  it("rejects SVG, GIF, HTML, other RIFF files and truncated headers", () => {
    expect(sniffImageFormat(ascii("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffImageFormat(ascii("GIF89a"))).toBeNull();
    expect(sniffImageFormat(ascii("<!doctype html><script>"))).toBeNull();
    expect(sniffImageFormat(ascii("RIFF\0\0\0\0WAVEfmt "))).toBeNull();
    expect(sniffImageFormat(bytes(0x89, 0x50, 0x4e))).toBeNull();
    expect(sniffImageFormat(bytes())).toBeNull();
  });
});

describe("avatarSizeProblem", () => {
  it("allows 1 byte to 2 MiB", () => {
    expect(avatarSizeProblem(0)).not.toBeNull();
    expect(avatarSizeProblem(1)).toBeNull();
    expect(avatarSizeProblem(AVATAR_MAX_BYTES)).toBeNull();
    expect(avatarSizeProblem(AVATAR_MAX_BYTES + 1)).toMatch(/2 MB/);
  });
});

describe("avatar paths", () => {
  it("builds and recognises the owner-scoped path", () => {
    const path = avatarObjectPath(UID, OBJ);
    expect(path).toBe(`${UID}/${OBJ}.webp`);
    expect(isAvatarPath(path)).toBe(true);
    expect(isOwnAvatarPath(UID, path)).toBe(true);
    expect(isOwnAvatarPath(OBJ, path)).toBe(false);
  });

  it("rejects traversal, other extensions, upper case and extra segments", () => {
    for (const bad of [`${UID}/../${OBJ}.webp`, `${UID}/${OBJ}.png`, `${UID}/${OBJ.toUpperCase()}.webp`, `${UID}/x/${OBJ}.webp`, `${OBJ}.webp`, ""]) {
      expect(isAvatarPath(bad)).toBe(false);
    }
  });

  it("avatarSrc points at the same-origin route only for valid paths", () => {
    expect(avatarSrc(`${UID}/${OBJ}.webp`)).toBe(`/api/avatars/${UID}/${OBJ}.webp`);
    expect(avatarSrc(null)).toBeNull();
    expect(avatarSrc("https://evil.example/x.webp")).toBeNull();
  });
});
