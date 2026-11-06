import { describe, expect, it } from "vitest";
import { campusDayParts, formatCampusDate, formatCampusTime } from "./campus-time";

describe("campus time display", () => {
  it("renders UTC instants in America/Los_Angeles (PST, after DST ends)", () => {
    // 2026-11-07T02:30Z is Fri Nov 6, 6:30 PM PST
    expect(formatCampusDate("2026-11-07T02:30:00Z")).toBe("Fri, Nov 6");
    expect(formatCampusTime("2026-11-07T02:30:00Z")).toMatch(/^6:30\sPM PST$/);
  });

  it("renders PDT during daylight time", () => {
    expect(formatCampusTime("2026-07-01T17:00:00Z")).toMatch(/^10:00\sAM PDT$/);
  });

  it("produces calendar tile parts in campus time", () => {
    expect(campusDayParts("2026-11-07T02:30:00Z")).toEqual({ month: "NOV", day: "6" });
  });
});
