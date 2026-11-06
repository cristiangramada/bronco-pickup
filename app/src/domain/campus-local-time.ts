import { CAMPUS_TIME_ZONE } from "./vocabulary";

/**
 * Campus wall-clock time ⇄ UTC (D04). Pure and timezone-independent of the device: every
 * conversion goes through Intl with America/Los_Angeles, never the browser's local zone.
 *
 * Mirrors app_private.campus_local_to_utc in the database, which stays the authority:
 *  - a local time that doesn't exist (clocks spring forward) is rejected;
 *  - a local time that happens twice (clocks fall back) needs an explicit offset;
 *  - a supplied offset must be valid for that local time.
 */

export const CAMPUS_OFFSETS = ["-07:00", "-08:00"] as const;
export type UtcOffset = (typeof CAMPUS_OFFSETS)[number];

/** PDT is UTC−7, PST is UTC−8. */
export const OFFSET_LABELS: Record<UtcOffset, string> = { "-07:00": "PDT", "-08:00": "PST" };

const OFFSET_HOURS: Record<UtcOffset, number> = { "-07:00": 7, "-08:00": 8 };

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isUtcOffset(value: unknown): value is UtcOffset {
  return value === "-07:00" || value === "-08:00";
}

/** A real calendar date written as YYYY-MM-DD (rejects 2026-02-30 and years before 1000). */
export function isCalendarDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1000) return false;
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** HH:MM on a 24-hour clock. */
export function isClockTime(value: string): boolean {
  return TIME_RE.test(value);
}

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: CAMPUS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Campus wall-clock parts of an instant: { localDate: "YYYY-MM-DD", localTime: "HH:MM" }. */
function campusParts(instant: Date): { localDate: string; localTime: string } {
  const p = Object.fromEntries(partsFmt.formatToParts(instant).map((x) => [x.type, x.value]));
  return { localDate: `${p.year}-${p.month}-${p.day}`, localTime: `${p.hour}:${p.minute}` };
}

/** The instant a campus wall time would be at a given offset (not checked for validity). */
function atOffset(localDate: string, localTime: string, offset: UtcOffset): Date {
  const [y, mo, d] = localDate.split("-").map(Number);
  const [h, mi] = localTime.split(":").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) + OFFSET_HOURS[offset] * 3_600_000);
}

export type CampusTimeOption = { offset: UtcOffset; startsAt: Date };

/**
 * All instants a campus wall time can mean: none (spring-forward gap), one (normal), or two
 * (fall-back repeat, earlier PDT first). Inputs must already be a valid date and time.
 */
export function campusTimeOptions(localDate: string, localTime: string): CampusTimeOption[] {
  const options: CampusTimeOption[] = [];
  for (const offset of CAMPUS_OFFSETS) {
    const startsAt = atOffset(localDate, localTime, offset);
    const back = campusParts(startsAt);
    if (back.localDate === localDate && back.localTime === localTime) options.push({ offset, startsAt });
  }
  return options.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export type CampusTimeResult =
  | { ok: true; startsAt: Date; offset: UtcOffset; ambiguous: boolean }
  | { ok: false; field: "localTime" | "utcOffset"; message: string };

export const NONEXISTENT_TIME_MESSAGE =
  "That time doesn't exist on this date in campus time, because clocks spring forward an hour. Choose another time.";
export const AMBIGUOUS_TIME_MESSAGE =
  "This time happens twice on this date, because clocks fall back an hour. Choose which one you mean.";
export const OFFSET_MISMATCH_MESSAGE = "That offset doesn't match campus time on this date.";

/** Resolve a campus wall time to one UTC instant (D04). */
export function resolveCampusTime(localDate: string, localTime: string, offset: UtcOffset | null): CampusTimeResult {
  const options = campusTimeOptions(localDate, localTime);
  if (options.length === 0) return { ok: false, field: "localTime", message: NONEXISTENT_TIME_MESSAGE };
  const ambiguous = options.length > 1;
  if (offset) {
    const match = options.find((o) => o.offset === offset);
    if (!match) return { ok: false, field: "utcOffset", message: OFFSET_MISMATCH_MESSAGE };
    return { ok: true, startsAt: match.startsAt, offset, ambiguous };
  }
  if (ambiguous) return { ok: false, field: "utcOffset", message: AMBIGUOUS_TIME_MESSAGE };
  return { ok: true, startsAt: options[0].startsAt, offset: options[0].offset, ambiguous };
}

/** Campus date/time of a stored instant, with the offset only when the wall time is ambiguous. */
export function toCampusLocal(iso: string | Date): { localDate: string; localTime: string; utcOffset: UtcOffset | null } {
  const instant = new Date(iso);
  const { localDate, localTime } = campusParts(instant);
  const options = campusTimeOptions(localDate, localTime);
  const match = options.length > 1 ? options.find((o) => o.startsAt.getTime() === instant.getTime()) : undefined;
  return { localDate, localTime, utcOffset: match?.offset ?? null };
}

/** Today's campus date (YYYY-MM-DD) at `now`. */
export function campusToday(now: Date): string {
  return campusParts(now).localDate;
}

/** A YYYY-MM-DD date `days` calendar days later (calendar arithmetic, not 24-hour steps). */
export function addCalendarDays(localDate: string, days: number): string {
  const [y, mo, d] = localDate.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10);
}
