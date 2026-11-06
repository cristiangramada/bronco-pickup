import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { removeAvatar, replaceAvatar, saveProfile, type AvatarDeps } from "@/application/profile";
import { AppError } from "@/application/errors";
import { createAvatarProcessor } from "@/data/avatar-image";
import { createProfileRepository, downloadAvatar } from "@/data/profile-repository";
import { createGameRepository } from "@/data/game-repository";
import { anon, createStudent, gameInput, newRequestId, privileged, type Student } from "./helpers";

/**
 * Stage 4 profiles and avatars against the real local stack (FR-02, D06, A03, NFR-06): the
 * production adapters and use cases, each run with a student's own signed-in client. Nothing here
 * is mocked; cross-user attempts go straight to the APIs, the way a student bypassing the UI would.
 */

let a: Student;
let b: Student;
let JPEG_WITH_EXIF: Uint8Array;

function deps(student: Student, over: Partial<AvatarDeps> = {}): AvatarDeps {
  return { repo: createProfileRepository(student.db), processor: createAvatarProcessor(), newObjectId: randomUUID, ...over };
}

async function storedAvatar(userId: string): Promise<string | null> {
  const { rows } = await privileged.query<{ avatar_path: string | null }>("select avatar_path from public.profiles where id = $1", [userId]);
  return rows[0].avatar_path;
}

async function folder(owner: Student): Promise<string[]> {
  const { rows } = await privileged.query<{ name: string }>("select name from storage.objects where bucket_id = 'avatars' and name like $1 order by name", [`${owner.id}/%`]);
  return rows.map((r) => r.name);
}

const file = (bytes: Uint8Array) => ({ size: bytes.byteLength, bytes: async () => bytes });

beforeAll(async () => {
  [a, b] = await Promise.all([createStudent("pf-a", { displayName: "Profile Owner" }), createStudent("pf-b", { displayName: "Other Student" })]);
  JPEG_WITH_EXIF = new Uint8Array(
    await sharp({ create: { width: 900, height: 600, channels: 3, background: "#ffb81c" } })
      .withExif({ IFD0: { Copyright: "SECRET-EXIF-MARKER" } })
      .jpeg()
      .toBuffer(),
  );
});

describe("profile editing through the production adapter", () => {
  it("saves and reads back name, bio, sports and per-sport skills (persists across requests)", async () => {
    const result = await saveProfile(createProfileRepository(a.db), a.id, {
      displayName: "  Maya R  ",
      bio: "After-class tennis.\r\nWeekend soccer.",
      sports: ["soccer", "tennis"],
      skills: { tennis: "intermediate", soccer: "beginner" },
    });
    expect(result).toEqual({ ok: true, message: "Profile saved." });
    // A fresh read (a new request in the app) sees the same values.
    const again = await createProfileRepository(a.db).getOwnProfile(a.id);
    expect(again).toMatchObject({
      id: a.id,
      displayName: "Maya R",
      bio: "After-class tennis.\nWeekend soccer.",
      preferredSports: ["soccer", "tennis"],
      skillLevels: { soccer: "beginner", tennis: "intermediate" },
      role: "student",
    });
  });

  it("returns field errors and changes nothing for invalid input", async () => {
    const result = await saveProfile(createProfileRepository(a.db), a.id, { displayName: "", bio: "x".repeat(501), sports: ["tennis"], skills: {} });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["bio", "displayName", "skill_tennis"]);
    expect((await createProfileRepository(a.db).getOwnProfile(a.id))?.displayName).toBe("Maya R");
  });

  it("a student cannot edit another student's profile through the adapter (no row → NOT_FOUND)", async () => {
    const result = await saveProfile(createProfileRepository(b.db), a.id, { displayName: "Hijacked", bio: "", sports: [], skills: {} });
    expect(result).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect((await createProfileRepository(a.db).getOwnProfile(a.id))?.displayName).toBe("Maya R");
    expect(await createProfileRepository(b.db).getOwnProfile(a.id)).toBeNull();
  });

  it("visitors cannot read or update profiles", async () => {
    await expect(createProfileRepository(anon()).getOwnProfile(a.id)).rejects.toBeInstanceOf(AppError);
    const res = await anon().from("profiles").update({ display_name: "Visitor" }).eq("id", a.id).select();
    expect(res.error?.code).toBe("42501");
  });

  it("role stays out of reach: a direct update that includes role is refused as a whole", async () => {
    const res = await a.db.from("profiles").update({ display_name: "Admin?", role: "administrator" } as never).eq("id", a.id).select();
    expect(res.error?.code).toBe("42501");
    const { rows } = await privileged.query("select role, display_name from public.profiles where id = $1", [a.id]);
    expect(rows[0]).toEqual({ role: "student", display_name: "Maya R" });
  });
});

describe("avatars end to end (real image processing + Storage + profile row)", () => {
  let first: string;

  it("adds a photo: stored as a metadata-free 512×512 WebP at <own id>/<uuid>.webp", async () => {
    const result = await replaceAvatar(deps(a), a.id, file(JPEG_WITH_EXIF));
    expect(result).toEqual({ ok: true, message: "Photo added." });
    first = (await storedAvatar(a.id))!;
    expect(first).toMatch(new RegExp(`^${a.id}/[0-9a-f-]{36}\\.webp$`));
    expect(await folder(a)).toEqual([first]);

    const blob = await downloadAvatar(b.db, first); // another confirmed student can see it (A03)
    expect(blob).not.toBeNull();
    const bytes = Buffer.from(await blob!.arrayBuffer());
    const meta = await sharp(bytes).metadata();
    expect([meta.format, meta.width, meta.height, meta.exif]).toEqual(["webp", 512, 512, undefined]);
    expect(bytes.includes("SECRET-EXIF-MARKER")).toBe(false);
  });

  it("game details show the updated avatar and name without rewriting the organizer id", async () => {
    const games = createGameRepository(a.db);
    const created = await games.createGame(gameInput(), newRequestId());
    const seenByB = await createGameRepository(b.db).getGame(created.id);
    expect(seenByB.organizer).toEqual({ id: a.id, displayName: "Maya R", avatarPath: first });
    // Visitors still get no names or avatars (A03).
    const seenByVisitor = await createGameRepository(anon()).getGame(created.id);
    expect(seenByVisitor.organizer).toBeNull();
  });

  it("replaces the photo and deletes the previous object", async () => {
    const result = await replaceAvatar(deps(a), a.id, file(JPEG_WITH_EXIF));
    expect(result).toEqual({ ok: true, message: "Photo replaced." });
    const second = (await storedAvatar(a.id))!;
    expect(second).not.toBe(first);
    expect(await folder(a)).toEqual([second]);
  });

  it("refuses non-images at the trusted boundary and keeps the current photo", async () => {
    const before = await storedAvatar(a.id);
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
    expect(await replaceAvatar(deps(a), a.id, file(svg))).toMatchObject({ ok: false, code: "VALIDATION" });
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode("<html></html>")]);
    expect(await replaceAvatar(deps(a), a.id, file(fakePng))).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await replaceAvatar(deps(a), a.id, file(new Uint8Array(2 * 1024 * 1024 + 1)))).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await storedAvatar(a.id)).toBe(before);
    expect(await folder(a)).toEqual([before]);
  });

  it("a failed profile update removes the new object again (partial failure)", async () => {
    const before = await storedAvatar(a.id);
    const repo = createProfileRepository(a.db);
    const failing = { ...repo, setAvatarPath: async () => Promise.reject(new AppError("UNAVAILABLE", "Try again shortly.")) };
    expect(await replaceAvatar(deps(a, { repo: failing }), a.id, file(JPEG_WITH_EXIF))).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    expect(await storedAvatar(a.id)).toBe(before);
    expect(await folder(a)).toEqual([before]);
  });

  it("leftovers from an earlier failed cleanup are cleared on the next upload", async () => {
    const leftover = `${a.id}/${randomUUID()}.webp`;
    const webp = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#000" } }).webp().toBuffer();
    expect((await a.db.storage.from("avatars").upload(leftover, webp, { contentType: "image/webp" })).error).toBeNull();
    expect(await replaceAvatar(deps(a), a.id, file(JPEG_WITH_EXIF))).toMatchObject({ ok: true });
    const current = await storedAvatar(a.id);
    expect(await folder(a)).toEqual([current]);
  });

  it("removes the photo: profile falls back to initials and the object is deleted", async () => {
    expect(await removeAvatar(deps(a), a.id)).toEqual({ ok: true, message: "Photo removed. Your initials are shown instead." });
    expect(await storedAvatar(a.id)).toBeNull();
    expect(await folder(a)).toEqual([]);
  });
});

describe("avatar cross-user and direct-API protection", () => {
  let bAvatar: string;

  beforeAll(async () => {
    expect(await replaceAvatar(deps(b), b.id, file(JPEG_WITH_EXIF))).toMatchObject({ ok: true });
    bAvatar = (await storedAvatar(b.id))!;
  });

  it("a student cannot point their profile at another student's photo", async () => {
    const res = await a.db.from("profiles").update({ avatar_path: bAvatar }).eq("id", a.id).select();
    expect(res.error?.code).toMatch(/^23/);
    expect(await storedAvatar(a.id)).toBeNull();
  });

  it("a student cannot set an avatar path that is not an existing object of theirs", async () => {
    for (const path of [`${a.id}/${randomUUID()}.webp`, `${a.id}/avatar.png`, `${a.id}/../${bAvatar}`]) {
      const res = await a.db.from("profiles").update({ avatar_path: path }).eq("id", a.id).select();
      expect(res.error?.code, path).toMatch(/^23/);
    }
  });

  it("a student cannot change, replace or remove another student's photo", async () => {
    const res = await a.db.from("profiles").update({ avatar_path: null }).eq("id", b.id).select();
    expect(res.data).toEqual([]);
    const repoA = createProfileRepository(a.db);
    expect(await repoA.removeAvatarObjects([bAvatar])).toEqual([]);
    await expect(repoA.putAvatarObject(bAvatar, new Uint8Array([1]))).rejects.toBeInstanceOf(AppError);
    // The use cases only ever act on the caller's own row and folder.
    expect(await removeAvatar(deps(a), b.id)).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await storedAvatar(b.id)).toBe(bAvatar);
    expect(await folder(b)).toEqual([bAvatar]);
  });

  it("visitors cannot download avatars (A03)", async () => {
    expect(await downloadAvatar(anon(), bAvatar)).toBeNull();
  });
});
