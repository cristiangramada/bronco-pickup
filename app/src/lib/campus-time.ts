import { CAMPUS_TIME_ZONE } from "@/domain/vocabulary";

/**
 * Display helpers that always render in campus time (D04), independent of the browser timezone.
 * Parsing/validation of local input times is implemented with game creation (Stage 5).
 */

const dateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
});

const timeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const dayPartsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: CAMPUS_TIME_ZONE,
  month: "short",
  day: "numeric",
});

export function formatCampusDate(iso: string | Date): string {
  return dateFmt.format(new Date(iso));
}

export function formatCampusTime(iso: string | Date): string {
  return timeFmt.format(new Date(iso));
}

/** e.g. { month: "NOV", day: "7" } for calendar-style tiles. */
export function campusDayParts(iso: string | Date): { month: string; day: string } {
  const parts = dayPartsFmt.formatToParts(new Date(iso));
  return {
    month: (parts.find((p) => p.type === "month")?.value ?? "").toUpperCase(),
    day: parts.find((p) => p.type === "day")?.value ?? "",
  };
}
