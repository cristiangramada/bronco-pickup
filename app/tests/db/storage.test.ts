import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { createStudent, env, privileged, type Student } from "./helpers";

/**
 * Avatar bucket protection (D06, A03), as narrowed by the Stage 4 profile_avatars migration:
 * WebP only, "<own id>/<uuid>.webp" names only, no overwrites, at most 3 objects per student.
 * Every call here goes straight to the Storage API with a student's own session (no app code), so
 * these are the rules a student who bypasses the UI still meets.
 */

let WEBP: Buffer;
let PNG: Buffer;
let a: Student;
let b: Student;

const objectName = (owner: Student) => `${owner.id}/${randomUUID()}.webp`;

beforeAll(async () => {
  const img = sharp({ create: { width: 32, height: 32, channels: 3, background: "#0d644f" } });
  [WEBP, PNG] = await Promise.all([img.clone().webp().toBuffer(), img.clone().png().toBuffer()]);
  [a, b] = await Promise.all([createStudent("store-a"), createStudent("store-b")]);
});

function visitorStorage() {
  return createClient(env.apiUrl, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
}

async function objectCount(owner: Student): Promise<number> {
  const { rows } = await privileged.query<{ n: string }>("select count(*) as n from storage.objects where bucket_id = 'avatars' and name like $1", [`${owner.id}/%`]);
  return Number(rows[0].n);
}

describe("avatars bucket", () => {
  let aPath: string;

  it("a student can upload a WebP into their own folder and other confirmed students can read it", async () => {
    aPath = objectName(a);
    const up = await a.db.storage.from("avatars").upload(aPath, WEBP, { contentType: "image/webp" });
    expect(up.error).toBeNull();
    const read = await b.db.storage.from("avatars").download(aPath);
    expect(read.error).toBeNull();
    expect(read.data?.size).toBe(WEBP.length);
  });

  it("visitors cannot read or list avatars (A03)", async () => {
    const read = await visitorStorage().from("avatars").download(aPath);
    expect(read.error).not.toBeNull();
    const list = await visitorStorage().from("avatars").list(a.id);
    expect(list.data ?? []).toEqual([]);
    const pub = visitorStorage().from("avatars").getPublicUrl(aPath);
    const res = await fetch(pub.data.publicUrl);
    expect(res.ok).toBe(false);
  });

  it("a student cannot write, overwrite or delete in another student's folder", async () => {
    const intoOther = await b.db.storage.from("avatars").upload(objectName(a), WEBP, { contentType: "image/webp" });
    expect(intoOther.error).not.toBeNull();
    const overwrite = await b.db.storage.from("avatars").upload(aPath, WEBP, { contentType: "image/webp", upsert: true });
    expect(overwrite.error).not.toBeNull();
    const update = await b.db.storage.from("avatars").update(aPath, WEBP, { contentType: "image/webp" });
    expect(update.error).not.toBeNull();
    const del = await b.db.storage.from("avatars").remove([aPath]);
    expect(del.data ?? []).toEqual([]); // nothing deleted
    const still = await a.db.storage.from("avatars").download(aPath);
    expect(still.error).toBeNull();
  });

  it("objects are immutable: even the owner cannot overwrite one", async () => {
    const upsert = await a.db.storage.from("avatars").upload(aPath, WEBP, { contentType: "image/webp", upsert: true });
    expect(upsert.error).not.toBeNull();
    const update = await a.db.storage.from("avatars").update(aPath, WEBP, { contentType: "image/webp" });
    expect(update.error).not.toBeNull();
  });

  it("visitors cannot upload", async () => {
    const up = await visitorStorage().from("avatars").upload(`${a.id}/${randomUUID()}.webp`, WEBP, { contentType: "image/webp" });
    expect(up.error).not.toBeNull();
  });

  it("only re-encoded WebP is stored: PNG, JPEG, SVG and oversized uploads are refused", async () => {
    const png = await a.db.storage.from("avatars").upload(objectName(a), PNG, { contentType: "image/png" });
    expect(png.error).not.toBeNull();
    const svg = await a.db.storage.from("avatars").upload(objectName(a), Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), { contentType: "image/svg+xml" });
    expect(svg.error).not.toBeNull();
    const big = await a.db.storage.from("avatars").upload(objectName(a), Buffer.alloc(2 * 1024 * 1024 + 1), { contentType: "image/webp" });
    expect(big.error).not.toBeNull();
  });

  it("object names must be <own id>/<lower-case uuid>.webp", async () => {
    for (const name of [`${a.id}/avatar.webp`, `${a.id}/${randomUUID()}.png`, `${a.id}/${randomUUID().toUpperCase()}.webp`, `${a.id}/x/${randomUUID()}.webp`, `${randomUUID()}.webp`]) {
      const up = await a.db.storage.from("avatars").upload(name, WEBP, { contentType: "image/webp" });
      expect(up.error, name).not.toBeNull();
    }
  });

  it("a student can keep at most 3 objects in their folder", async () => {
    // a already has one object from the first test.
    for (let i = 0; i < 2; i++) {
      const up = await a.db.storage.from("avatars").upload(objectName(a), WEBP, { contentType: "image/webp" });
      expect(up.error).toBeNull();
    }
    expect(await objectCount(a)).toBe(3);
    const fourth = await a.db.storage.from("avatars").upload(objectName(a), WEBP, { contentType: "image/webp" });
    expect(fourth.error).not.toBeNull();
    expect(await objectCount(a)).toBe(3);
  });

  it("the owner can delete their own objects", async () => {
    const list = await a.db.storage.from("avatars").list(a.id);
    const names = (list.data ?? []).map((o) => `${a.id}/${o.name}`);
    expect(names).toHaveLength(3);
    const del = await a.db.storage.from("avatars").remove(names);
    expect(del.error).toBeNull();
    expect(del.data).toHaveLength(3);
    expect(await objectCount(a)).toBe(0);
  });
});
