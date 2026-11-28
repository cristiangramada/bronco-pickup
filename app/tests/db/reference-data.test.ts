import { describe, expect, it } from "vitest";
import { LOCATION_SPORTS, LOCATIONS, SPORTS } from "@/domain/vocabulary";
import { anon, createStudent, privileged } from "./helpers";

describe("schema from migrations", () => {
  it("has row level security enabled on every public table", async () => {
    const { rows } = await privileged.query<{ tablename: string; rowsecurity: boolean }>(
      "select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename",
    );
    expect(rows.map((r) => r.tablename)).toEqual([
      "games", "location_sports", "locations", "messages", "participations", "profiles", "reports", "sports",
    ]);
    expect(rows.every((r) => r.rowsecurity)).toBe(true);
  });

  it("keeps reports default-deny while Stage 11 grants only the message privileges it needs", async () => {
    const { rows } = await privileged.query(
      `select grantee, table_name, privilege_type from information_schema.role_table_grants
        where table_schema = 'public' and table_name in ('messages', 'reports')
          and grantee in ('anon', 'authenticated', 'service_role')`,
    );
    expect(rows.filter((row) => row.table_name === "reports")).toEqual([]);
    expect(rows.filter((row) => row.table_name === "messages")).toEqual([
      { grantee: "authenticated", table_name: "messages", privilege_type: "INSERT" },
      { grantee: "authenticated", table_name: "messages", privilege_type: "SELECT" },
    ]);
  });

  it("gives every SECURITY DEFINER function a fixed search_path", async () => {
    const { rows } = await privileged.query<{ name: string }>(
      `select n.nspname || '.' || p.proname as name
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'app_private') and p.prosecdef
          and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });

  it("exposes no public function to anon except get_game, health_check and list_games (Stage 6)", async () => {
    const { rows } = await privileged.query<{ routine_name: string }>(
      `select distinct routine_name from information_schema.routine_privileges
        where routine_schema = 'public' and grantee in ('anon', 'PUBLIC') order by 1`,
    );
    expect(rows.map((r) => r.routine_name)).toEqual(["get_game", "health_check", "list_games"]);
  });

  it("keeps the discovery helpers private (no EXECUTE for API roles)", async () => {
    const { rows } = await privileged.query<{ role: string; fn: string; allowed: boolean }>(
      `select r.role, f.fn, has_function_privilege(r.role, f.fn, 'execute') as allowed
         from unnest(array['anon', 'authenticated']) as r (role)
         cross join unnest(array['app_private.skill_filter_matches(text, text)', 'app_private.search_terms(text)']) as f (fn)`,
    );
    expect(rows.filter((r) => r.allowed)).toEqual([]);
  });
});

describe("A07 reference data matches src/domain/vocabulary.ts", () => {
  it("sports, locations and mapping are identical (read as a visitor)", async () => {
    const db = anon();
    const sports = await db.from("sports").select("id, name").order("sort_order");
    const locations = await db.from("locations").select("id, name").order("sort_order");
    const mapping = await db.from("location_sports").select("location_id, sport_id");
    expect(sports.error).toBeNull();
    expect(locations.error).toBeNull();
    expect(mapping.error).toBeNull();

    expect(sports.data).toEqual(SPORTS.map((s) => ({ id: s.id, name: s.label })));
    expect(locations.data).toEqual(LOCATIONS.map((l) => ({ id: l.id, name: l.label })));
    const dbMap = new Map<string, string[]>();
    for (const row of mapping.data ?? []) dbMap.set(row.location_id, [...(dbMap.get(row.location_id) ?? []), row.sport_id]);
    for (const [loc, sports] of Object.entries(LOCATION_SPORTS)) {
      expect([...(dbMap.get(loc) ?? [])].sort()).toEqual([...sports].sort());
    }
    expect(mapping.data).toHaveLength(Object.values(LOCATION_SPORTS).flat().length);
  });

  it("cannot be modified by visitors or students", async () => {
    const student = await createStudent("refdata");
    for (const db of [anon(), student.db]) {
      const ins = await db.from("sports").insert({ id: "curling", name: "Curling", sort_order: 99 });
      expect(ins.error?.code).toBe("42501");
      const upd = await db.from("locations").update({ name: "Hacked" }).eq("id", "bric").select();
      expect(upd.error?.code).toBe("42501");
      const del = await db.from("location_sports").delete().eq("location_id", "bric").select();
      expect(del.error?.code).toBe("42501");
    }
    const { rows } = await privileged.query("select name from public.locations where id = 'bric'");
    expect(rows[0].name).toBe("BRIC");
  });
});
