import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  campusTimeOptions,
  campusToday,
  isCalendarDate,
  isClockTime,
  isUtcOffset,
  resolveCampusTime,
  toCampusLocal,
} from "./campus-local-time";

/**
 * D04 campus time. Dates are fixed, real DST transitions in America/Los_Angeles:
 * 2027-03-14 02:00 → 03:00 (spring forward) and 2027-11-07 02:00 → 01:00 (fall back).
 */

describe("input formats", () => {
  it.each([
    ["2026-11-07", true],
    ["2028-02-29", true],
    ["2027-02-29", false],
    ["2026-02-30", false],
    ["2026-13-01", false],
    ["2026-1-07", false],
    ["0999-01-01", false],
    ["", false],
  ])("isCalendarDate(%j) = %s", (v, ok) => expect(isCalendarDate(v)).toBe(ok));

  it.each([
    ["00:00", true],
    ["23:59", true],
    ["24:00", false],
    ["7:30", false],
    ["12:60", false],
    ["16:00:00", false],
  ])("isClockTime(%j) = %s", (v, ok) => expect(isClockTime(v)).toBe(ok));

  it("knows the two campus offsets only", () => {
    expect(isUtcOffset("-07:00")).toBe(true);
    expect(isUtcOffset("-08:00")).toBe(true);
    expect(isUtcOffset("+00:00")).toBe(false);
    expect(isUtcOffset(null)).toBe(false);
  });
});

describe("resolveCampusTime", () => {
  it("converts PST and PDT wall times to UTC", () => {
    expect(resolveCampusTime("2026-11-20", "18:30", null)).toEqual({
      ok: true,
      startsAt: new Date("2026-11-21T02:30:00Z"),
      offset: "-08:00",
      ambiguous: false,
    });
    expect(resolveCampusTime("2027-07-01", "10:00", null)).toMatchObject({ ok: true, startsAt: new Date("2027-07-01T17:00:00Z"), offset: "-07:00" });
  });

  it("rejects a time that doesn't exist when clocks spring forward", () => {
    expect(campusTimeOptions("2027-03-14", "02:30")).toEqual([]);
    expect(resolveCampusTime("2027-03-14", "02:30", null)).toMatchObject({ ok: false, field: "localTime" });
    expect(resolveCampusTime("2027-03-14", "02:30", "-08:00")).toMatchObject({ ok: false, field: "localTime" });
    // Either side of the gap is fine.
    expect(resolveCampusTime("2027-03-14", "01:59", null)).toMatchObject({ ok: true, offset: "-08:00" });
    expect(resolveCampusTime("2027-03-14", "03:00", null)).toMatchObject({ ok: true, offset: "-07:00" });
  });

  it("asks which one is meant for the repeated hour when clocks fall back", () => {
    const options = campusTimeOptions("2027-11-07", "01:30");
    expect(options.map((o) => [o.offset, o.startsAt.toISOString()])).toEqual([
      ["-07:00", "2027-11-07T08:30:00.000Z"],
      ["-08:00", "2027-11-07T09:30:00.000Z"],
    ]);
    expect(resolveCampusTime("2027-11-07", "01:30", null)).toMatchObject({ ok: false, field: "utcOffset" });
    expect(resolveCampusTime("2027-11-07", "01:30", "-07:00")).toMatchObject({ ok: true, ambiguous: true, startsAt: new Date("2027-11-07T08:30:00Z") });
    expect(resolveCampusTime("2027-11-07", "01:30", "-08:00")).toMatchObject({ ok: true, ambiguous: true, startsAt: new Date("2027-11-07T09:30:00Z") });
  });

  it("rejects an offset that doesn't match campus time on that date", () => {
    expect(resolveCampusTime("2026-11-20", "18:30", "-07:00")).toMatchObject({ ok: false, field: "utcOffset" });
    // A matching offset on an unambiguous time is accepted.
    expect(resolveCampusTime("2026-11-20", "18:30", "-08:00")).toMatchObject({ ok: true, ambiguous: false });
  });
});

describe("toCampusLocal", () => {
  it("returns campus wall time, independent of the machine's time zone", () => {
    expect(toCampusLocal("2026-11-21T02:30:00Z")).toEqual({ localDate: "2026-11-20", localTime: "18:30", utcOffset: null });
  });

  it("keeps the offset only for the repeated hour, so an edit round-trips exactly", () => {
    expect(toCampusLocal("2027-11-07T08:30:00Z")).toEqual({ localDate: "2027-11-07", localTime: "01:30", utcOffset: "-07:00" });
    expect(toCampusLocal("2027-11-07T09:30:00Z")).toEqual({ localDate: "2027-11-07", localTime: "01:30", utcOffset: "-08:00" });
  });
});

describe("campus calendar", () => {
  it("uses the campus date, not the UTC date", () => {
    // 2026-11-07T05:00Z is still Nov 6 on campus (9 PM PST).
    expect(campusToday(new Date("2026-11-07T05:00:00Z"))).toBe("2026-11-06");
    expect(campusToday(new Date("2026-11-07T08:00:00Z"))).toBe("2026-11-07");
  });

  it("adds calendar days across months, years and leap days", () => {
    expect(addCalendarDays("2026-11-06", 1)).toBe("2026-11-07");
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addCalendarDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});
