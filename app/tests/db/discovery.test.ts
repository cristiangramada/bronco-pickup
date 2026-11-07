import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { discoverGames } from "@/application/discovery";
import type { DiscoveryCard } from "@/application/dto";
import { createDiscoveryRepository } from "@/data/discovery-repository";
import { createGameRepository } from "@/data/game-repository";
import { EMPTY_FILTERS, skillFilterMatches, type DiscoveryFilters } from "@/domain/discovery-rules";
import type { Atmosphere, Location, SkillLevel, Sport } from "@/domain/vocabulary";
import { anon, campusDate, codeOf, createStudent, env, newRequestId, privileged, rawPayload, type Student } from "./helpers";

/**
 * Stage 6 (FR-03, FR-04, FR-07 agreement): list_games against the local database, through the same
 * adapter and use case the /games page uses, with a visitor and with students' real sessions.
 *
 * Isolation: other suites (and the dev seed) may have games in this database, so every fixture title
 * carries a token unique to this run and every query searches for it. That also exercises search.
 */

// Search matches substrings, so no token may contain another.
const RUN = env.runId.toLowerCase().replace(/[^a-z0-9]/g, "");
const T = `zq${RUN}a`;
const T_PAGE = `zq${RUN}b`;
const T_DST = `zq${RUN}c`;

let organizer: Student;
let b: Student;
let c: Student;

interface Fixture {
  key: string;
  id: string;
  title: string;
  sport: Sport;
  location: Location;
  skill: SkillLevel;
  atmosphere: Atmosphere;
  day: number;
  max: number;
  joiners: Student[];
}

const fixtures: Fixture[] = [];
const byKey = (key: string) => fixtures.find((f) => f.key === key)!;

async function create(
  student: Student,
  input: { title: string; sport: Sport; location: Location; skill?: SkillLevel; atmosphere?: Atmosphere; date: string; time: string; max?: number; offset?: string },
): Promise<string> {
  const { data, error } = await student.db.rpc("create_game", {
    p_input: rawPayload({
      title: input.title,
      sport: input.sport,
      location: input.location,
      skill_level: input.skill ?? "intermediate",
      atmosphere: input.atmosphere ?? "casual",
      local_date: input.date,
      local_time: input.time,
      max_players: input.max ?? 10,
      ...(input.offset ? { utc_offset: input.offset } : {}),
    }),
    p_request_id: newRequestId(),
  });
  if (error) throw new Error(`create_game(${input.title}): ${error.message} ${error.details}`);
  return (data as { id: string }).id;
}

async function join(student: Student, gameId: string) {
  const { error } = await student.db.rpc("join_game", { p_game_id: gameId });
  if (error) throw new Error(`join_game: ${error.message}`);
}

const visitorRepo = () => createDiscoveryRepository(anon());

/** Every match for the filters (follows the cursors), in order. */
async function allMatches(filters: Partial<DiscoveryFilters>, repo = visitorRepo(), limit = 50): Promise<DiscoveryCard[]> {
  const full = { ...EMPTY_FILTERS, ...filters };
  const out: DiscoveryCard[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 50; i++) {
    const result = await discoverGames(repo, full, cursor, limit);
    if (!result.ok) throw new Error(`discoverGames failed: ${result.code}`);
    out.push(...result.page.items);
    cursor = result.page.nextCursor;
    if (!cursor) return out;
  }
  throw new Error("too many pages");
}

const titles = (cards: DiscoveryCard[]) => cards.map((g) => g.title);
const keysOf = (cards: DiscoveryCard[]) => cards.map((g) => fixtures.find((f) => f.id === g.id)?.key ?? `?${g.title}`);

beforeAll(async () => {
  [organizer, b, c] = await Promise.all([
    createStudent("disc-org", { displayName: "Discovery Organizer" }),
    createStudent("disc-b"),
    createStudent("disc-c"),
  ]);

  const specs: Omit<Fixture, "id">[] = [
    { key: "tennis", title: `${T} Sunset Doubles`, sport: "tennis", location: "tennis_courts", skill: "beginner", atmosphere: "casual", day: 2, max: 2, joiners: [b] },
    { key: "hoops", title: `${T} Hoops Night`, sport: "basketball", location: "bric", skill: "all_levels", atmosphere: "competitive", day: 2, max: 10, joiners: [] },
    { key: "soccer", title: `${T} Evening Scrimmage`, sport: "soccer", location: "auxiliary_athletics_field", skill: "intermediate", atmosphere: "competitive", day: 3, max: 14, joiners: [c] },
    { key: "volley", title: `${T} Spike Session`, sport: "volleyball", location: "bric", skill: "advanced", atmosphere: "casual", day: 3, max: 12, joiners: [] },
    { key: "badminton", title: `${T} Shuttle Doubles`, sport: "badminton", location: "bronco_commons", skill: "intermediate", atmosphere: "casual", day: 4, max: 4, joiners: [b, c] },
  ];
  const times = ["16:00", "18:00", "18:30", "19:30", "13:00"];
  for (const [i, spec] of specs.entries()) {
    const id = await create(organizer, { title: spec.title, sport: spec.sport, location: spec.location, skill: spec.skill, atmosphere: spec.atmosphere, date: campusDate(spec.day), time: times[i], max: spec.max });
    for (const j of spec.joiners) await join(j, id);
    fixtures.push({ ...spec, id });
  }

  // Excluded from discovery: a started game and a removed game (D05).
  const past = await create(organizer, { title: `${T} Already Started`, sport: "tennis", location: "tennis_courts", date: campusDate(2), time: "10:00" });
  await privileged.shiftGameStart(past, "-1 hour");
  const removed = await create(organizer, { title: `${T} Removed Game`, sport: "tennis", location: "tennis_courts", date: campusDate(2), time: "11:00" });
  await privileged.removeGame(removed, organizer.id);
  // Starts in a few seconds: listed now, gone once it starts (database time decides).
  const soon = await create(organizer, { title: `${T} Starting Soon`, sport: "tennis", location: "tennis_courts", date: campusDate(5), time: "09:00" });
  await privileged.shiftGameStart(soon, "3 seconds");
  fixtures.push({ key: "soon", id: soon, title: `${T} Starting Soon`, sport: "tennis", location: "tennis_courts", skill: "intermediate", atmosphere: "casual", day: 0, max: 10, joiners: [] });
});

afterAll(async () => {
  await privileged.query("delete from public.games where title like $1", [`zq${RUN}%`]);
});

describe("browse (FR-03)", () => {
  it("lists only future active games, sorted by start then id, with committed counts", async () => {
    const cards = await allMatches({ q: T });
    expect(keysOf(cards)[0]).toBe("soon");
    expect(new Set(keysOf(cards))).toEqual(new Set(fixtures.map((f) => f.key)));
    expect(titles(cards).some((t) => t.includes("Already Started") || t.includes("Removed"))).toBe(false);
    const sorted = [...cards].sort((x, y) => x.startsAt.localeCompare(y.startsAt) || x.id.localeCompare(y.id));
    expect(cards.map((g) => g.id)).toEqual(sorted.map((g) => g.id));

    const tennis = cards.find((g) => g.id === byKey("tennis").id)!;
    expect(tennis).toMatchObject({ participantCount: 2, maxPlayers: 2, spotsLeft: 0, status: "full" });
    const badminton = cards.find((g) => g.id === byKey("badminton").id)!;
    expect(badminton).toMatchObject({ participantCount: 3, maxPlayers: 4, spotsLeft: 1, status: "open" });
  });

  it("drops a game the moment it starts (database time)", async () => {
    const soon = byKey("soon");
    await new Promise((r) => setTimeout(r, 3500));
    const cards = await allMatches({ q: T });
    expect(cards.map((g) => g.id)).not.toContain(soon.id);
    fixtures.splice(fixtures.indexOf(soon), 1);
  });

  it("visitors get counts only; students also get the organizer's name (A03), never private fields", async () => {
    const visitor = await anon().rpc("list_games", { p_query: T });
    const student = await c.db.rpc("list_games", { p_query: T });
    expect(visitor.error).toBeNull();
    expect(student.error).toBeNull();
    const vItems = (visitor.data as { items: Record<string, unknown>[] }).items;
    const sItems = (student.data as { items: Record<string, unknown>[] }).items;
    expect(vItems.length).toBe(fixtures.length);
    expect(vItems.every((i) => i.organizer === null)).toBe(true);
    expect(sItems.every((i) => (i.organizer as { display_name: string }).display_name === "Discovery Organizer")).toBe(true);
    for (const raw of [JSON.stringify(visitor.data), JSON.stringify(student.data)]) {
      expect(raw).not.toMatch(/@cpp\.edu|create_request|removed_at|removed_by|organizer_id|email|body|bio|role/);
    }
    expect(Object.keys(vItems[0]).sort()).toEqual(
      ["atmosphere", "id", "location", "max_players", "organizer", "participant_count", "skill_level", "spots_left", "sport", "starts_at", "status", "title"].sort(),
    );
    // Visitors still have no direct access to who joined.
    const direct = await anon().from("participations").select("user_id");
    expect(direct.error).not.toBeNull();
  });

  it("cards agree with get_game on capacity, attendance, spots and status (FR-07)", async () => {
    for (const viewer of [anon(), b.db]) {
      const cards = await allMatches({ q: T }, createDiscoveryRepository(viewer));
      const details = createGameRepository(viewer);
      for (const card of cards) {
        const detail = await details.getGame(card.id);
        expect({ n: detail.participantCount, max: detail.maxPlayers, left: detail.spotsLeft, status: detail.status, starts: detail.startsAt }).toEqual({
          n: card.participantCount,
          max: card.maxPlayers,
          left: card.spotsLeft,
          status: card.status,
          starts: card.startsAt,
        });
        if (detail.participants) expect(detail.participants).toHaveLength(card.participantCount);
      }
    }
  });
});

describe("search normalization", () => {
  const search = async (q: string) => keysOf(await allMatches({ q })).sort();

  it("ignores case and extra whitespace", async () => {
    expect(await search(`  ${T.toUpperCase()}\t\n  SUNSET   `)).toEqual(["tennis"]);
  });

  it("matches title, sport label and location label, every word required", async () => {
    expect(await search(`${T} doubles`)).toEqual(["badminton", "tennis"]);
    expect(await search(`${T} doubles tennis`)).toEqual(["tennis"]);
    expect(await search(`${T} basket`)).toEqual(["hoops"]);
    expect(await search(`${T} bric`)).toEqual(["hoops", "volley"]);
    expect(await search(`${T} athletics field`)).toEqual(["soccer"]);
    expect(await search(`${T} nothing-like-this`)).toEqual([]);
  });

  it("treats % _ and \\ as literal characters, not patterns", async () => {
    expect(await search(`${T} %`)).toEqual([]);
    expect(await search(`${T} _`)).toEqual([]);
    expect(await search(`${T} \\`)).toEqual([]);
  });
});

describe("filters (FR-04)", () => {
  const match = async (filters: Partial<DiscoveryFilters>) => keysOf(await allMatches({ q: T, ...filters })).sort();

  it("each filter on its own", async () => {
    expect(await match({ sport: "tennis" })).toEqual(["tennis"]);
    expect(await match({ location: "bric" })).toEqual(["hoops", "volley"]);
    expect(await match({ atmosphere: "competitive" })).toEqual(["hoops", "soccer"]);
    expect(await match({ date: campusDate(3) })).toEqual(["soccer", "volley"]);
    expect(await match({ availability: "open" })).toEqual(["badminton", "hoops", "soccer", "volley"]);
  });

  it("skill level uses the shared All levels rule", async () => {
    expect(await match({ skill: "beginner" })).toEqual(["hoops", "tennis"]);
    expect(await match({ skill: "intermediate" })).toEqual(["badminton", "hoops", "soccer"]);
    expect(await match({ skill: "advanced" })).toEqual(["hoops", "volley"]);
    expect(await match({ skill: "all_levels" })).toEqual(["hoops"]);
  });

  it("combinations AND together", async () => {
    expect(await match({ sport: "badminton", location: "bronco_commons", skill: "intermediate", availability: "open" })).toEqual(["badminton"]);
    expect(await match({ sport: "tennis", availability: "open" })).toEqual([]);
    expect(await match({ date: campusDate(2), atmosphere: "competitive" })).toEqual(["hoops"]);
    expect(await match({ location: "bric", skill: "advanced", atmosphere: "casual" })).toEqual(["volley"]);
    expect(await match({ q: `${T} doubles`, availability: "open" })).toEqual(["badminton"]);
  });

  it("every skill × atmosphere × availability combination matches the domain rules", async () => {
    const skills: (SkillLevel | null)[] = [null, "beginner", "intermediate", "advanced", "all_levels"];
    const moods: (Atmosphere | null)[] = [null, "casual", "competitive"];
    for (const skill of skills)
      for (const atmosphere of moods)
        for (const availability of ["all", "open"] as const) {
          const expected = fixtures
            .filter((f) => skillFilterMatches(skill, f.skill))
            .filter((f) => atmosphere === null || f.atmosphere === atmosphere)
            .filter((f) => availability === "all" || 1 + f.joiners.length < f.max)
            .map((f) => f.key)
            .sort();
          expect(await match({ skill, atmosphere, availability }), JSON.stringify({ skill, atmosphere, availability })).toEqual(expected);
        }
  });

  it("every sport × location × date combination matches the fixtures", async () => {
    const sports: (Sport | null)[] = [null, "tennis", "basketball", "soccer", "volleyball", "badminton"];
    const locations: (Location | null)[] = [null, "bric", "tennis_courts", "auxiliary_athletics_field", "bronco_commons"];
    const days = [null, 2, 3, 4];
    for (const sport of sports)
      for (const location of locations)
        for (const day of days) {
          const expected = fixtures
            .filter((f) => (sport === null || f.sport === sport) && (location === null || f.location === location) && (day === null || f.day === day))
            .map((f) => f.key)
            .sort();
          expect(await match({ sport, location, date: day === null ? null : campusDate(day) }), JSON.stringify({ sport, location, day })).toEqual(expected);
        }
  });

  it("refuses invalid inputs and oversized requests", async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ p_sport: "curling" }, "sport"],
      [{ p_location: "kellogg" }, "location"],
      [{ p_skill: "pro" }, "skill"],
      [{ p_atmosphere: "chill" }, "atmosphere"],
      [{ p_query: "x".repeat(101) }, "q"],
      [{ p_query: "a b c d e f g h i j k" }, "q"],
      [{ p_limit: 0 }, "limit"],
      [{ p_limit: 51 }, "limit"],
      [{ p_cursor_id: fixtures[0].id }, "cursor"],
      [{ p_direction: "sideways" }, "cursor"],
    ];
    for (const [args, field] of cases) {
      const { error } = await anon().rpc("list_games", args as never);
      expect(codeOf(error), JSON.stringify(args)).toBe("VALIDATION");
      expect(JSON.parse(error!.hint!)).toHaveProperty(field);
    }
    const ok = await anon().rpc("list_games", { p_query: `${"x".repeat(98)}  `, p_limit: 50 });
    expect(ok.error).toBeNull();
  });
});

describe("pagination", () => {
  // 9 games, 3 full; two share one start time (with microseconds) so the id tiebreak matters.
  const pageGames: { id: string; full: boolean }[] = [];

  beforeAll(async () => {
    for (let i = 0; i < 9; i++) {
      const full = i % 3 === 1;
      const id = await create(organizer, {
        title: `${T_PAGE} Page Game ${i}`,
        sport: "basketball",
        location: "bric",
        date: campusDate(6),
        time: `1${i}:00`,
        max: full ? 2 : 6,
      });
      if (full) await join(b, id);
      pageGames.push({ id, full });
    }
    await privileged.query("update public.games set starts_at = date_trunc('day', starts_at) + interval '10 hours 0.123456 seconds' where id = any($1::uuid[])", [
      [pageGames[0].id, pageGames[2].id],
    ]);
  });

  const expectedOrder = async (openOnly: boolean) => {
    const { rows } = await privileged.query<{ id: string }>(
      `select g.id from public.games g
        where g.title like $1 and g.status = 'active' and g.starts_at > now()
          and (not $2 or (select count(*) from public.participations p where p.game_id = g.id) < g.max_players)
        order by g.starts_at, g.id`,
      [`${T_PAGE}%`, openOnly],
    );
    return rows.map((r) => r.id);
  };

  for (const availability of ["all", "open"] as const) {
    for (const limit of [1, 2, 3, 5, 6]) {
      it(`walks every page forward and back without gaps or repeats (${availability}, ${limit} per page)`, async () => {
        const filters = { ...EMPTY_FILTERS, q: T_PAGE, availability };
        const expected = await expectedOrder(availability === "open");
        expect(expected.length).toBe(availability === "open" ? 6 : 9);

        const repo = visitorRepo();
        const pages: string[][] = [];
        const prevCursors: (string | null)[] = [];
        let cursor: string | null = null;
        do {
          const result = await discoverGames(repo, filters, cursor, limit);
          if (!result.ok) throw new Error(result.code);
          expect(result.page.total).toBe(expected.length);
          pages.push(result.page.items.map((g) => g.id));
          prevCursors.push(result.page.prevCursor);
          cursor = result.page.nextCursor;
        } while (cursor);

        expect(pages.flat()).toEqual(expected);
        expect(pages.slice(0, -1).every((p) => p.length === limit)).toBe(true);
        expect(pages.at(-1)!.length).toBeGreaterThan(0); // never an empty trailing page
        expect(prevCursors[0]).toBeNull();
        if (availability === "open") expect(pages.flat().some((id) => pageGames.find((g) => g.id === id)?.full)).toBe(false);

        // Back from the last page reproduces the same pages in reverse.
        let back = prevCursors.at(-1)!;
        for (let i = pages.length - 2; i >= 0; i--) {
          const result = await discoverGames(repo, filters, back, limit);
          if (!result.ok) throw new Error(result.code);
          expect(result.page.items.map((g) => g.id)).toEqual(pages[i]);
          back = result.page.prevCursor!;
          if (i === 0) expect(result.page.prevCursor).toBeNull();
        }
      });
    }
  }

  it("keeps later pages stable when an earlier game fills up (keyset, not offsets)", async () => {
    const filters = { ...EMPTY_FILTERS, q: T_PAGE, availability: "open" as const };
    const expected = await expectedOrder(true);
    const repo = visitorRepo();
    const first = await discoverGames(repo, filters, null, 2);
    if (!first.ok) throw new Error(first.code);
    expect(first.page.items.map((g) => g.id)).toEqual(expected.slice(0, 2));

    // Fill the first game on page one, then ask for page two with the old cursor.
    const target = first.page.items[0];
    await privileged.query("update public.games set max_players = 2 where id = $1", [target.id]);
    await join(c, target.id);
    const second = await discoverGames(repo, filters, first.page.nextCursor, 2);
    if (!second.ok) throw new Error(second.code);
    expect(second.page.items.map((g) => g.id)).toEqual(expected.slice(2, 4));
    expect(second.page.total).toBe(expected.length - 1);
  });

  it("refuses a cursor made for other filters and starts from the first page", async () => {
    const first = await discoverGames(visitorRepo(), { ...EMPTY_FILTERS, q: T_PAGE }, null, 2);
    if (!first.ok) throw new Error(first.code);
    const reused = await discoverGames(visitorRepo(), { ...EMPTY_FILTERS, q: T_PAGE, availability: "open" }, first.page.nextCursor, 2);
    if (!reused.ok) throw new Error(reused.code);
    expect(reused.cursorReset).toBe(true);
    expect(reused.page.isFirstPage).toBe(true);
  });
});

describe("campus dates (D04)", () => {
  /** Next Sunday number `nth` (1-based) of `month` (0-based) at least 3 days away, as YYYY-MM-DD. */
  function nextNthSunday(month: number, nth: number): string {
    const now = Date.now();
    for (let year = new Date().getUTCFullYear(); ; year++) {
      const first = new Date(Date.UTC(year, month, 1));
      const day = 1 + ((7 - first.getUTCDay()) % 7) + 7 * (nth - 1);
      const date = Date.UTC(year, month, day);
      if (date > now + 3 * 86_400_000) return new Date(date).toISOString().slice(0, 10);
    }
  }
  const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

  const fallBack = nextNthSunday(10, 1); // 25-hour day
  const springForward = nextNthSunday(2, 2); // 23-hour day
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const make = async (key: string, date: string, time: string, offset?: string) => {
      ids[key] = await create(organizer, { title: `${T_DST} ${key}`, sport: "soccer", location: "bronco_commons", date, time, offset });
    };
    await make("fb-before", shift(fallBack, -1), "23:59");
    await make("fb-midnight", fallBack, "00:00");
    await make("fb-repeat-pdt", fallBack, "01:30", "-07:00");
    await make("fb-repeat-pst", fallBack, "01:30", "-08:00");
    await make("fb-late", fallBack, "23:30"); // a 24-hour day from midnight PDT would miss this
    await make("fb-next", shift(fallBack, 1), "00:00");
    await make("sf-before", shift(springForward, -1), "23:59");
    await make("sf-midnight", springForward, "00:00");
    await make("sf-late", springForward, "23:30");
    await make("sf-next", shift(springForward, 1), "00:30"); // a 24-hour day would wrongly include this
  });

  const onDay = async (date: string) =>
    (await allMatches({ q: T_DST, date })).map((g) => g.title.replace(`${T_DST} `, ""));

  it("the fall-back day (25 hours) runs from campus midnight to the next campus midnight", async () => {
    expect(await onDay(fallBack)).toEqual(["fb-midnight", "fb-repeat-pdt", "fb-repeat-pst", "fb-late"]);
    expect(await onDay(shift(fallBack, 1))).toEqual(["fb-next"]);
    expect(await onDay(shift(fallBack, -1))).toEqual(["fb-before"]);
  });

  it("the spring-forward day (23 hours) does the same", async () => {
    expect(await onDay(springForward)).toEqual(["sf-midnight", "sf-late"]);
    expect(await onDay(shift(springForward, 1))).toEqual(["sf-next"]);
    expect(await onDay(shift(springForward, -1))).toEqual(["sf-before"]);
  });

  it("a game at exactly campus midnight belongs to the day that starts then", async () => {
    const { rows } = await privileged.query<{ local: string }>(
      "select to_char(starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD HH24:MI') as local from public.games where id = $1",
      [ids["fb-next"]],
    );
    expect(rows[0].local).toBe(`${shift(fallBack, 1)} 00:00`);
  });

  it("a past date simply has no upcoming games", async () => {
    expect(await allMatches({ q: T, date: campusDate(-1) })).toEqual([]);
  });
});
