import { describe, expect, it } from "vitest";
import { storageError, toOwnProfile } from "./profile-repository";

describe("toOwnProfile", () => {
  it("maps the row and drops unknown sports and skill values instead of showing them", () => {
    expect(
      toOwnProfile({
        id: "u1",
        display_name: "Maya",
        avatar_path: null,
        bio: "",
        preferred_sports: ["tennis", "curling", "soccer"],
        skill_levels: { tennis: "advanced", soccer: "pro", curling: "beginner" },
        role: "student",
        updated_at: "2026-11-05T00:00:00Z",
      }),
    ).toEqual({
      id: "u1",
      displayName: "Maya",
      avatarPath: null,
      bio: "",
      preferredSports: ["tennis", "soccer"],
      skillLevels: { tennis: "advanced" },
      role: "student",
      updatedAt: "2026-11-05T00:00:00Z",
    });
  });

  it("only ever reports the two known roles", () => {
    const row = { id: "u1", display_name: "A", avatar_path: null, bio: "", preferred_sports: [], skill_levels: {}, updated_at: "x" };
    expect(toOwnProfile({ ...row, role: "administrator" }).role).toBe("administrator");
    expect(toOwnProfile({ ...row, role: "superuser" }).role).toBe("student");
  });
});

describe("storageError", () => {
  it("maps Storage failures to the error contract without leaking provider text", () => {
    expect(storageError({ statusCode: "401", message: "jwt expired" }).code).toBe("UNAUTHENTICATED");
    expect(storageError({ statusCode: "403", message: "x" }).code).toBe("FORBIDDEN");
    expect(storageError({ statusCode: "400", message: "new row violates row-level security policy" }).code).toBe("FORBIDDEN");
    expect(storageError({ statusCode: "413", message: "Payload too large" })).toMatchObject({ code: "VALIDATION", message: "Choose an image of 2 MB or less." });
    expect(storageError({ status: 0, message: "fetch failed" }).code).toBe("UNAVAILABLE");
    expect(storageError({ statusCode: "503" }).code).toBe("UNAVAILABLE");
    const other = storageError({ statusCode: "400", message: "invalid key: secret detail" });
    expect(other.code).toBe("INTERNAL");
    expect(other.message).not.toContain("secret");
    expect(storageError(null).code).toBe("UNAVAILABLE");
  });
});
