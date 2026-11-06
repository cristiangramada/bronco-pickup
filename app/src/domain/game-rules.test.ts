import { describe, expect, it } from "vitest";
import { belowAttendanceMessage, gameInputToFormValues, normalizeDescription, parseGameForm, wireFieldToFormField, type GameFormValues } from "./game-rules";

const NOW = new Date("2026-11-06T20:00:00Z"); // Fri Nov 6, 12:00 PM PST on campus

function form(overrides: Partial<GameFormValues> = {}): GameFormValues {
  return {
    title: "Friday Friendly Volleyball",
    sport: "volleyball",
    description: "Bring water.",
    localDate: "2026-11-07",
    localTime: "16:00",
    utcOffset: "",
    location: "bric",
    skillLevel: "intermediate",
    atmosphere: "casual",
    maxPlayers: "8",
    ...overrides,
  };
}

function errorsOf(values: GameFormValues, minPlayers?: number) {
  const r = parseGameForm(values, { now: NOW, minPlayers });
  return r.ok ? {} : r.fieldErrors;
}

describe("parseGameForm", () => {
  it("accepts a complete form and normalizes it", () => {
    const r = parseGameForm(form({ title: "  Sunset hoops ", description: " Line one\r\nLine two \n", maxPlayers: " 12 ", localTime: "16:00:00" }), { now: NOW });
    expect(r).toEqual({
      ok: true,
      startsAt: new Date("2026-11-08T00:00:00Z"),
      value: {
        title: "Sunset hoops",
        sport: "volleyball",
        description: "Line one\nLine two",
        localDate: "2026-11-07",
        localTime: "16:00",
        utcOffset: null,
        location: "bric",
        skillLevel: "intermediate",
        atmosphere: "casual",
        maxPlayers: 12,
      },
    });
  });

  it("reports every missing required field at once", () => {
    const empty: GameFormValues = { title: " ", sport: "", description: "\n", localDate: "", localTime: "", utcOffset: "", location: "", skillLevel: "", atmosphere: "", maxPlayers: "" };
    expect(Object.keys(errorsOf(empty)).sort()).toEqual(["atmosphere", "description", "localDate", "localTime", "location", "maxPlayers", "skillLevel", "sport", "title"]);
  });

  it("enforces the D06 length limits after trimming", () => {
    expect(errorsOf(form({ title: "x".repeat(120) }))).toEqual({});
    expect(errorsOf(form({ title: "x".repeat(121) })).title).toEqual(["Use 120 characters or fewer."]);
    expect(errorsOf(form({ description: "x".repeat(2000) }))).toEqual({});
    expect(errorsOf(form({ description: "x".repeat(2001) })).description).toEqual(["Use 2000 characters or fewer."]);
    // CRLF counts as one character, as the student sees it.
    expect(errorsOf(form({ description: `${"x".repeat(999)}\r\n${"y".repeat(1000)}` }))).toEqual({});
  });

  it("accepts only known vocabulary (A07, A08, D06)", () => {
    const e = errorsOf(form({ sport: "curling", location: "moon", skillLevel: "pro", atmosphere: "wild" }));
    expect(Object.keys(e).sort()).toEqual(["atmosphere", "location", "skillLevel", "sport"]);
    expect(errorsOf(form({ skillLevel: "advanced" }))).toEqual({});
    expect(errorsOf(form({ skillLevel: "all_levels", atmosphere: "competitive" }))).toEqual({});
  });

  it("requires the sport to be offered at the location (A07)", () => {
    expect(errorsOf(form({ sport: "tennis", location: "bric" })).location).toEqual(["Tennis isn't offered at BRIC. Choose a location that offers it."]);
    expect(errorsOf(form({ sport: "tennis", location: "tennis_courts" }))).toEqual({});
    expect(errorsOf(form({ sport: "soccer", location: "bronco_commons" }))).toEqual({});
  });

  it.each(["1", "31", "4.5", "-3", "abc", "1e1", ""])("rejects capacity %j (whole number 2–30, A04)", (maxPlayers) => {
    expect(errorsOf(form({ maxPlayers })).maxPlayers).toEqual(["Enter a whole number from 2 to 30."]);
  });

  it.each(["2", "30"])("accepts capacity bound %s", (maxPlayers) => {
    expect(errorsOf(form({ maxPlayers }))).toEqual({});
  });

  it("doesn't let capacity drop below current attendance when editing (D03)", () => {
    expect(errorsOf(form({ maxPlayers: "4" }), 5).maxPlayers).toEqual([belowAttendanceMessage(5)]);
    expect(errorsOf(form({ maxPlayers: "5" }), 5)).toEqual({});
  });

  it("rejects past dates and times using campus time", () => {
    expect(errorsOf(form({ localDate: "2026-11-05" })).localDate).toEqual(["Choose today or a later date."]);
    expect(errorsOf(form({ localDate: "2026-11-06", localTime: "12:00" })).localTime).toEqual(["Choose a time in the future."]);
    expect(errorsOf(form({ localDate: "2026-11-06", localTime: "11:59" })).localTime).toEqual(["Choose a time in the future."]);
    expect(errorsOf(form({ localDate: "2026-11-06", localTime: "12:01" }))).toEqual({});
  });

  it("rejects malformed dates and times", () => {
    expect(errorsOf(form({ localDate: "2026-02-30" })).localDate).toEqual(["Enter a real calendar date."]);
    expect(errorsOf(form({ localDate: "11/07/2026" })).localDate).toEqual(["Choose a date."]);
    expect(errorsOf(form({ localTime: "4pm" })).localTime).toEqual(["Choose a start time."]);
  });

  it("handles daylight-saving changes explicitly (D04)", () => {
    expect(errorsOf(form({ localDate: "2027-03-14", localTime: "02:30" })).localTime?.[0]).toMatch(/doesn't exist/);
    expect(errorsOf(form({ localDate: "2027-11-07", localTime: "01:30" })).utcOffset?.[0]).toMatch(/happens twice/);
    const pst = parseGameForm(form({ localDate: "2027-11-07", localTime: "01:30", utcOffset: "-08:00" }), { now: NOW });
    expect(pst.ok && pst.value.utcOffset).toBe("-08:00");
    expect(errorsOf(form({ utcOffset: "+01:00" })).utcOffset).toEqual(["Choose PDT (UTC−7) or PST (UTC−8)."]);
    expect(errorsOf(form({ utcOffset: "-07:00" })).utcOffset?.[0]).toMatch(/doesn't match/);
  });

  it("drops an offset the time doesn't need, so the database gets the canonical payload", () => {
    const r = parseGameForm(form({ utcOffset: "-08:00" }), { now: NOW });
    expect(r.ok && r.value.utcOffset).toBeNull();
  });
});

describe("helpers", () => {
  it("normalizes descriptions like the database trims them", () => {
    expect(normalizeDescription("\t a\r\nb\rc \n")).toBe("a\nb\nc");
  });

  it("round-trips stored input into form values", () => {
    expect(
      gameInputToFormValues({
        title: "T", sport: "tennis", description: "D", localDate: "2027-11-07", localTime: "01:30", utcOffset: "-08:00",
        location: "tennis_courts", skillLevel: "advanced", atmosphere: "competitive", maxPlayers: 4,
      }),
    ).toEqual({
      title: "T", sport: "tennis", description: "D", localDate: "2027-11-07", localTime: "01:30", utcOffset: "-08:00",
      location: "tennis_courts", skillLevel: "advanced", atmosphere: "competitive", maxPlayers: "4",
    });
  });

  it("maps database field names to form field names", () => {
    expect(wireFieldToFormField("max_players")).toBe("maxPlayers");
    expect(wireFieldToFormField("local_time")).toBe("localTime");
    expect(wireFieldToFormField("utc_offset")).toBe("utcOffset");
    expect(wireFieldToFormField("organizer_id")).toBe("_form");
  });
});
