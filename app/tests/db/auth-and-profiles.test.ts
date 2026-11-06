import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { anon, createStudent, env, privileged, signIn, testEmail, testPassword, type Student } from "./helpers";

function publicAuth() {
  return createClient(env.apiUrl, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }).auth;
}

describe("D01/A01 eligibility at the Auth boundary (not just the form)", () => {
  const ineligible = [
    "someone@gmail.com",
    `bp-test-${env.runId}-sub@mail.cpp.edu`,
    `bp-test-${env.runId}-suffix@cpp.edu.evil.com`,
    `bp-test-${env.runId}-lookalike@cpp-edu.com`,
    `bp-test-${env.runId}-lookalike2@xcpp.edu`,
  ];

  it.each(ineligible)("public signup rejects %s", async (email) => {
    const { data, error } = await publicAuth().signUp({ email, password: testPassword() });
    expect(error).not.toBeNull();
    expect(error?.status).toBe(403);
    expect(error?.message).toMatch(/cpp\.edu/);
    expect(data.user).toBeNull();
    const { rows } = await privileged.query("select 1 from auth.users where email = $1", [email.toLowerCase()]);
    expect(rows).toHaveLength(0);
  });

  it("the Auth admin API cannot create an ineligible user either", async () => {
    const { error } = await privileged.authAdmin().createUser({ email: `bp-test-${env.runId}-adm@gmail.com`, password: testPassword(), email_confirm: true });
    expect(error).not.toBeNull();
  });

  it("the database trigger refuses ineligible emails even if the hook were bypassed", async () => {
    const user = await privileged.createUser("trigger-backstop");
    await expect(privileged.query("update auth.users set email = 'x@gmail.com' where id = $1", [user.id])).rejects.toThrow(/auth_users_cpp_email_required/);
  });

  it("an eligible signup is created unconfirmed, cannot sign in yet, and is bootstrapped as a student", async () => {
    const email = testEmail("signup");
    const password = testPassword();
    const { data, error } = await publicAuth().signUp({
      email: email.toUpperCase(),
      password,
      options: { data: { display_name: "  New Bronco  ", role: "administrator" } },
    });
    expect(error).toBeNull();
    expect(data.session).toBeNull(); // confirmation required (A01)
    const userId = data.user!.id;

    const signInAttempt = await publicAuth().signInWithPassword({ email, password });
    expect(signInAttempt.error?.code).toBe("email_not_confirmed");

    const { rows } = await privileged.query<{ display_name: string; role: string }>(
      "select display_name, role from public.profiles where id = $1",
      [userId],
    );
    expect(rows).toEqual([{ display_name: "New Bronco", role: "student" }]); // metadata role ignored
  });

  it("A02: Auth rejects passwords shorter than 8 characters", async () => {
    const { error } = await publicAuth().signUp({ email: testEmail("shortpw"), password: "Ab1!xyz" });
    expect(error).not.toBeNull();
    expect(error?.code).toBe("weak_password");
  });
});

describe("profiles RLS and role protection", () => {
  let a: Student;
  let b: Student;

  beforeAll(async () => {
    [a, b] = await Promise.all([createStudent("prof-a", { displayName: "Profile A" }), createStudent("prof-b", { displayName: "Profile B" })]);
  });

  it("a student reads only their own full profile", async () => {
    const own = await a.db.from("profiles").select("*");
    expect(own.error).toBeNull();
    expect(own.data?.map((p) => p.id)).toEqual([a.id]);
    expect(own.data?.[0].role).toBe("student");

    const other = await a.db.from("profiles").select("*").eq("id", b.id);
    expect(other.data).toEqual([]);
  });

  it("visitors cannot read profiles at all", async () => {
    const res = await anon().from("profiles").select("id, display_name");
    expect(res.error?.code).toBe("42501");
  });

  it("a student edits their own allowed fields", async () => {
    const res = await a.db
      .from("profiles")
      .update({ display_name: "  Alex A.  ", bio: "Plays most weekends.", preferred_sports: ["tennis", "pickleball"], skill_levels: { tennis: "advanced", pickleball: "beginner" } })
      .eq("id", a.id)
      .select("display_name, bio, preferred_sports, skill_levels")
      .single();
    expect(res.error).toBeNull();
    expect(res.data).toEqual({
      display_name: "Alex A.",
      bio: "Plays most weekends.",
      preferred_sports: ["tennis", "pickleball"],
      skill_levels: { tennis: "advanced", pickleball: "beginner" },
    });
  });

  it("rejects invalid profile values (constraints and validation trigger)", async () => {
    const cases = [
      { display_name: "   " },
      { display_name: "x".repeat(81) },
      { bio: "x".repeat(501) },
      { preferred_sports: ["curling"] },
      { preferred_sports: ["tennis"], skill_levels: { soccer: "beginner" } },
      { preferred_sports: ["tennis"], skill_levels: { tennis: "all_levels" } },
      { avatar_path: `${b.id}/avatar.png` },
      { avatar_path: `${a.id}/../${b.id}/avatar.png` },
    ];
    for (const patch of cases) {
      const res = await a.db.from("profiles").update(patch).eq("id", a.id).select();
      expect(res.error, JSON.stringify(patch)).not.toBeNull();
      expect(res.error?.code, JSON.stringify(patch)).toMatch(/^23/);
    }
  });

  it("a student cannot edit another student's profile", async () => {
    const res = await a.db.from("profiles").update({ display_name: "Hijacked" }).eq("id", b.id).select();
    expect(res.error).toBeNull();
    expect(res.data).toEqual([]); // RLS filters the row: nothing updated
    const { rows } = await privileged.query("select display_name from public.profiles where id = $1", [b.id]);
    expect(rows[0].display_name).toBe("Profile B");
  });

  it("role, id and timestamps cannot be changed through the API", async () => {
    for (const patch of [{ role: "administrator" }, { id: b.id }, { created_at: "2000-01-01T00:00:00Z" }, { updated_at: "2000-01-01T00:00:00Z" }]) {
      const res = await a.db.from("profiles").update(patch).eq("id", a.id).select();
      expect(res.error?.code, JSON.stringify(patch)).toBe("42501");
    }
    const { rows } = await privileged.query("select role from public.profiles where id = $1", [a.id]);
    expect(rows[0].role).toBe("student");
  });

  it("students cannot insert or delete profiles", async () => {
    const ins = await a.db.from("profiles").insert({ id: a.id, display_name: "Dup" });
    expect(ins.error?.code).toBe("42501");
    const del = await a.db.from("profiles").delete().eq("id", a.id).select();
    expect(del.error?.code).toBe("42501");
  });

  it("the role guard holds even for privileged SQL outside the provisioning function", async () => {
    await expect(privileged.query("update public.profiles set role = 'administrator' where id = $1", [a.id])).rejects.toThrow(/profiles_role_protected/);
  });

  it("administrator provisioning is not reachable through the API", async () => {
    const res = await a.db.rpc("set_administrator" as never, { p_email: a.email, p_is_admin: true } as never);
    expect(res.error).not.toBeNull();
    const viaSchema = await a.db.schema("app_private" as never).rpc("set_administrator" as never, { p_email: a.email, p_is_admin: true } as never);
    expect(viaSchema.error).not.toBeNull();
  });

  it("the documented owner-only path provisions an administrator", async () => {
    const d = await createStudent("admin-d", { displayName: "Admin D" });
    await privileged.makeAdministrator(d.email);
    const res = await d.db.from("profiles").select("role").single();
    expect(res.data?.role).toBe("administrator");
  });
});

describe("D07 bootstrap retry", () => {
  it("ensure_profile recreates a missing profile and is idempotent", async () => {
    const user = await privileged.createUser("bootstrap", { displayName: "Boot Strap" });
    await privileged.query("delete from public.profiles where id = $1", [user.id]);
    const { db } = await signIn(user.email, user.password);

    const first = await db.rpc("ensure_profile");
    const second = await db.rpc("ensure_profile");
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    expect((first.data as { id: string; role: string; display_name: string }).id).toBe(user.id);
    expect((second.data as { role: string }).role).toBe("student");
    const { rows } = await privileged.query("select count(*)::int as n from public.profiles where id = $1", [user.id]);
    expect(rows[0].n).toBe(1);
  });

  it("visitors cannot call ensure_profile", async () => {
    const res = await anon().rpc("ensure_profile");
    expect(res.error?.code).toBe("42501");
  });
});

describe("A02 maximum (provider limit)", () => {
  it("Supabase Auth accepts 72 characters and rejects 73 (so A02's 128 cannot be honored as-is)", async () => {
    const ok = await publicAuth().signUp({ email: testEmail("pw72"), password: "a".repeat(71) + "B" });
    expect(ok.error).toBeNull();
    const tooLong = await publicAuth().signUp({ email: testEmail("pw73"), password: "a".repeat(72) + "B" });
    expect(tooLong.error?.message).toMatch(/72 characters/);
  });
});
