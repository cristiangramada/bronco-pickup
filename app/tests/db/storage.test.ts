import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { createStudent, env, type Student } from "./helpers";

/** Avatar bucket protection (D06, A03). Content checks/re-encoding come with profiles (Stage 4). */

// Smallest valid PNG (1×1, transparent).
const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6300010000000500010d0a2db40000000049454e44ae426082",
  "hex",
);

let a: Student;
let b: Student;

beforeAll(async () => {
  [a, b] = await Promise.all([createStudent("store-a"), createStudent("store-b")]);
});

function visitorStorage() {
  return createClient(env.apiUrl, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
}

describe("avatars bucket", () => {
  it("a student can upload into their own folder and other confirmed students can read it", async () => {
    const path = `${a.id}/avatar.png`;
    const up = await a.db.storage.from("avatars").upload(path, PNG, { contentType: "image/png", upsert: true });
    expect(up.error).toBeNull();
    const read = await b.db.storage.from("avatars").download(path);
    expect(read.error).toBeNull();
    expect(read.data?.size).toBe(PNG.length);
  });

  it("visitors cannot read or list avatars (A03)", async () => {
    const read = await visitorStorage().from("avatars").download(`${a.id}/avatar.png`);
    expect(read.error).not.toBeNull();
    const list = await visitorStorage().from("avatars").list(a.id);
    expect(list.data ?? []).toEqual([]);
    const pub = visitorStorage().from("avatars").getPublicUrl(`${a.id}/avatar.png`);
    const res = await fetch(pub.data.publicUrl);
    expect(res.ok).toBe(false);
  });

  it("a student cannot write, overwrite or delete in another student's folder", async () => {
    const intoOther = await b.db.storage.from("avatars").upload(`${a.id}/evil.png`, PNG, { contentType: "image/png" });
    expect(intoOther.error).not.toBeNull();
    const overwrite = await b.db.storage.from("avatars").upload(`${a.id}/avatar.png`, PNG, { contentType: "image/png", upsert: true });
    expect(overwrite.error).not.toBeNull();
    const del = await b.db.storage.from("avatars").remove([`${a.id}/avatar.png`]);
    expect(del.data ?? []).toEqual([]); // nothing deleted
    const still = await a.db.storage.from("avatars").download(`${a.id}/avatar.png`);
    expect(still.error).toBeNull();
  });

  it("visitors cannot upload", async () => {
    const up = await visitorStorage().from("avatars").upload(`${a.id}/anon.png`, PNG, { contentType: "image/png" });
    expect(up.error).not.toBeNull();
  });

  it("rejects disallowed types (SVG) and files over 2 MiB", async () => {
    const svg = await a.db.storage.from("avatars").upload(`${a.id}/x.svg`, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), { contentType: "image/svg+xml" });
    expect(svg.error).not.toBeNull();
    const big = await a.db.storage.from("avatars").upload(`${a.id}/big.png`, Buffer.alloc(2 * 1024 * 1024 + 1), { contentType: "image/png" });
    expect(big.error).not.toBeNull();
  });

  it("the owner can delete their own avatar", async () => {
    const del = await a.db.storage.from("avatars").remove([`${a.id}/avatar.png`]);
    expect(del.error).toBeNull();
    expect(del.data).toHaveLength(1);
  });
});
