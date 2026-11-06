import { describe, expect, it, vi } from "vitest";
import { AppError } from "./errors";
import { removeAvatar, replaceAvatar, saveProfile, type AvatarDeps, type OwnProfile, type ProfileRepository } from "./profile";

const UID = "0b1e8a4c-7d2f-4c3a-9e5b-1a2b3c4d5e6f";
const OLD = `${UID}/11111111-1111-4111-8111-111111111111.webp`;
const NEW_ID = "22222222-2222-4222-8222-222222222222";
const NEW = `${UID}/${NEW_ID}.webp`;
const LEFTOVER = `${UID}/33333333-3333-4333-8333-333333333333.webp`;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const WEBP_OUT = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

function profile(over: Partial<OwnProfile> = {}): OwnProfile {
  return {
    id: UID,
    displayName: "Maya",
    avatarPath: null,
    bio: "",
    preferredSports: [],
    skillLevels: {},
    role: "student",
    updatedAt: "2026-11-05T00:00:00Z",
    ...over,
  };
}

function fakeRepo(over: Partial<ProfileRepository> = {}, current: OwnProfile | null = profile()): ProfileRepository {
  return {
    getOwnProfile: vi.fn(async () => current),
    updateOwnProfile: vi.fn(async (_id, edit) => profile({ ...edit })),
    setAvatarPath: vi.fn(async (_id, path) => profile({ avatarPath: path })),
    putAvatarObject: vi.fn(async () => {}),
    removeAvatarObjects: vi.fn(async (paths: string[]) => paths),
    listAvatarObjects: vi.fn(async () => (current?.avatarPath ? [current.avatarPath] : [])),
    ...over,
  };
}

function deps(repo: ProfileRepository, over: Partial<AvatarDeps> = {}): AvatarDeps {
  return {
    repo,
    processor: { toAvatarWebp: vi.fn(async () => WEBP_OUT) },
    newObjectId: () => NEW_ID,
    onCleanupFailure: vi.fn(),
    ...over,
  };
}

const file = (bytes: Uint8Array, size = bytes.byteLength) => ({ size, bytes: async () => bytes });

describe("saveProfile", () => {
  it("validates, then updates only the caller's editable fields", async () => {
    const repo = fakeRepo();
    const result = await saveProfile(repo, UID, { displayName: " Maya R ", bio: "Hi", sports: ["tennis"], skills: { tennis: "advanced" } });
    expect(result).toEqual({ ok: true, message: "Profile saved." });
    expect(repo.updateOwnProfile).toHaveBeenCalledWith(UID, { displayName: "Maya R", bio: "Hi", preferredSports: ["tennis"], skillLevels: { tennis: "advanced" } });
  });

  it("returns field errors and the typed values without calling the database", async () => {
    const repo = fakeRepo();
    const result = await saveProfile(repo, UID, { displayName: "", bio: "Hi", sports: ["tennis"], skills: {} });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("VALIDATION");
      expect(Object.keys(result.fieldErrors ?? {})).toEqual(["displayName", "skill_tennis"]);
      expect(result.values).toMatchObject({ displayName: "", bio: "Hi", sports: "tennis" });
    }
    expect(repo.updateOwnProfile).not.toHaveBeenCalled();
  });

  it("passes database errors through as safe messages", async () => {
    const repo = fakeRepo({ updateOwnProfile: vi.fn(async () => Promise.reject(new AppError("FORBIDDEN", "You don't have permission to do that."))) });
    const result = await saveProfile(repo, UID, { displayName: "Maya", bio: "", sports: [], skills: {} });
    expect(result).toMatchObject({ ok: false, code: "FORBIDDEN" });
    const crash = fakeRepo({ updateOwnProfile: vi.fn(async () => Promise.reject(new Error("socket hang up"))) });
    expect(await saveProfile(crash, UID, { displayName: "Maya", bio: "", sports: [], skills: {} })).toMatchObject({ ok: false, code: "INTERNAL", message: "Something went wrong. Please try again." });
  });
});

describe("replaceAvatar", () => {
  it("adds a first photo: processes, stores at a new owned path, then points the profile at it", async () => {
    const repo = fakeRepo();
    const d = deps(repo);
    const result = await replaceAvatar(d, UID, file(PNG));
    expect(result).toEqual({ ok: true, message: "Photo added." });
    expect(d.processor.toAvatarWebp).toHaveBeenCalledWith(PNG);
    expect(repo.putAvatarObject).toHaveBeenCalledWith(NEW, WEBP_OUT);
    expect(repo.setAvatarPath).toHaveBeenCalledWith(UID, NEW);
    expect(repo.removeAvatarObjects).not.toHaveBeenCalled();
  });

  it("replaces a photo and deletes the previous object and any leftovers", async () => {
    const repo = fakeRepo({ listAvatarObjects: vi.fn(async () => [OLD, LEFTOVER]) }, profile({ avatarPath: OLD }));
    const result = await replaceAvatar(deps(repo), UID, file(PNG));
    expect(result).toEqual({ ok: true, message: "Photo replaced." });
    expect(repo.removeAvatarObjects).toHaveBeenNthCalledWith(1, [LEFTOVER]);
    expect(repo.removeAvatarObjects).toHaveBeenNthCalledWith(2, [OLD]);
    // order: store new → update profile → delete old
    const put = vi.mocked(repo.putAvatarObject).mock.invocationCallOrder[0];
    const set = vi.mocked(repo.setAvatarPath).mock.invocationCallOrder[0];
    const del = vi.mocked(repo.removeAvatarObjects).mock.invocationCallOrder[1];
    expect(put).toBeLessThan(set);
    expect(set).toBeLessThan(del);
  });

  it("rejects missing, empty, oversized and non-image files before decoding", async () => {
    const repo = fakeRepo();
    const d = deps(repo);
    expect(await replaceAvatar(d, UID, null)).toMatchObject({ ok: false, code: "VALIDATION", fieldErrors: { avatar: ["Choose an image file."] } });
    expect(await replaceAvatar(d, UID, file(new Uint8Array()))).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await replaceAvatar(d, UID, file(PNG, 3 * 1024 * 1024))).toMatchObject({ ok: false, message: "Choose an image of 2 MB or less." });
    // declared size is small, real bytes are too big
    expect(await replaceAvatar(d, UID, file(new Uint8Array(2 * 1024 * 1024 + 1), 10))).toMatchObject({ ok: false, message: "Choose an image of 2 MB or less." });
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>");
    expect(await replaceAvatar(d, UID, file(svg))).toMatchObject({ ok: false, message: "Choose a JPEG, PNG or WebP image." });
    expect(d.processor.toAvatarWebp).not.toHaveBeenCalled();
    expect(repo.putAvatarObject).not.toHaveBeenCalled();
  });

  it("reports images the processor cannot decode as a field error and stores nothing", async () => {
    const repo = fakeRepo();
    const d = deps(repo, { processor: { toAvatarWebp: vi.fn(async () => Promise.reject(new AppError("VALIDATION", "This image could not be read."))) } });
    expect(await replaceAvatar(d, UID, file(PNG))).toMatchObject({ ok: false, code: "VALIDATION", fieldErrors: { avatar: ["This image could not be read."] } });
    expect(repo.putAvatarObject).not.toHaveBeenCalled();
  });

  it("keeps the old photo and removes the new object when the profile update fails", async () => {
    const repo = fakeRepo({ setAvatarPath: vi.fn(async () => Promise.reject(new AppError("UNAVAILABLE", "Try again shortly."))) }, profile({ avatarPath: OLD }));
    const result = await replaceAvatar(deps(repo), UID, file(PNG));
    expect(result).toMatchObject({ ok: false, code: "UNAVAILABLE", message: "Your photo was not saved. Try again shortly." });
    expect(repo.removeAvatarObjects).toHaveBeenCalledWith([NEW]);
    expect(repo.removeAvatarObjects).not.toHaveBeenCalledWith([OLD]);
  });

  it("reports a failed store without touching the profile", async () => {
    const repo = fakeRepo({ putAvatarObject: vi.fn(async () => Promise.reject(new AppError("FORBIDDEN", "You can only change your own photo."))) });
    expect(await replaceAvatar(deps(repo), UID, file(PNG))).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(repo.setAvatarPath).not.toHaveBeenCalled();
  });

  it("still succeeds when cleanup fails, and reports the cleanup problem", async () => {
    const repo = fakeRepo(
      { listAvatarObjects: vi.fn(async () => Promise.reject(new Error("down"))), removeAvatarObjects: vi.fn(async () => Promise.reject(new Error("down"))) },
      profile({ avatarPath: OLD }),
    );
    const d = deps(repo);
    expect(await replaceAvatar(d, UID, file(PNG))).toEqual({ ok: true, message: "Photo replaced." });
    expect(d.onCleanupFailure).toHaveBeenCalledTimes(2);
  });

  it("fails clearly when the profile row is missing or unreadable", async () => {
    expect(await replaceAvatar(deps(fakeRepo({}, null)), UID, file(PNG))).toMatchObject({ ok: false, code: "NOT_FOUND" });
    const broken = fakeRepo({ getOwnProfile: vi.fn(async () => Promise.reject(new AppError("UNAVAILABLE", "down"))) });
    expect(await replaceAvatar(deps(broken), UID, file(PNG))).toMatchObject({ ok: false, code: "UNAVAILABLE" });
  });

  it("never deletes a previous path outside the caller's folder", async () => {
    const foreign = "9b1e8a4c-7d2f-4c3a-9e5b-1a2b3c4d5e6f/11111111-1111-4111-8111-111111111111.webp";
    const repo = fakeRepo({ listAvatarObjects: vi.fn(async () => []) }, profile({ avatarPath: foreign }));
    await replaceAvatar(deps(repo), UID, file(PNG));
    expect(repo.removeAvatarObjects).not.toHaveBeenCalled();
  });
});

describe("removeAvatar", () => {
  it("clears the profile reference first, then deletes the object", async () => {
    const repo = fakeRepo({}, profile({ avatarPath: OLD }));
    expect(await removeAvatar({ repo }, UID)).toEqual({ ok: true, message: "Photo removed. Your initials are shown instead." });
    expect(repo.setAvatarPath).toHaveBeenCalledWith(UID, null);
    expect(vi.mocked(repo.setAvatarPath).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(repo.removeAvatarObjects).mock.invocationCallOrder[0]);
  });

  it("is a no-op without a photo and keeps the photo when the update fails", async () => {
    const none = fakeRepo();
    expect(await removeAvatar({ repo: none }, UID)).toMatchObject({ ok: true });
    expect(none.setAvatarPath).not.toHaveBeenCalled();

    const failing = fakeRepo({ setAvatarPath: vi.fn(async () => Promise.reject(new AppError("FORBIDDEN", "No."))) }, profile({ avatarPath: OLD }));
    expect(await removeAvatar({ repo: failing }, UID)).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(failing.removeAvatarObjects).not.toHaveBeenCalled();
  });

  it("succeeds when only the object deletion fails", async () => {
    const onCleanupFailure = vi.fn();
    const repo = fakeRepo({ removeAvatarObjects: vi.fn(async () => Promise.reject(new Error("down"))) }, profile({ avatarPath: OLD }));
    expect(await removeAvatar({ repo, onCleanupFailure }, UID)).toMatchObject({ ok: true });
    expect(onCleanupFailure).toHaveBeenCalledOnce();
  });

  it("fails clearly when the profile is missing", async () => {
    expect(await removeAvatar({ repo: fakeRepo({}, null) }, UID)).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});
