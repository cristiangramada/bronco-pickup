import { campusToday, isCalendarDate, isClockTime, isUtcOffset, resolveCampusTime, type UtcOffset } from "./campus-local-time";
import {
  CAPACITY,
  LIMITS,
  isAtmosphere,
  isLocation,
  isSkillLevel,
  isSport,
  isSportOfferedAt,
  locationLabel,
  sportLabel,
  type Atmosphere,
  type Location,
  type SkillLevel,
  type Sport,
} from "./vocabulary";

/**
 * Game field rules for create and edit (FR-05, FR-06, D03/D04/D06, A04/A07/A08). They mirror
 * app_private.parse_game_input so students get clear messages before a save; the database repeats
 * every check, plus the ones only it can make reliably (database time, attendance under lock,
 * ownership). Organizer, status and timestamps are never part of the editable fields.
 */

/** Full editable game fields in campus local time (D04). */
export interface GameInput {
  title: string;
  sport: Sport;
  description: string;
  /** Campus date, YYYY-MM-DD. */
  localDate: string;
  /** Campus time, HH:MM (24-hour). */
  localTime: string;
  /** Required only for the repeated hour when clocks fall back. */
  utcOffset?: UtcOffset | null;
  location: Location;
  skillLevel: SkillLevel;
  atmosphere: Atmosphere;
  maxPlayers: number;
}

/** Raw form values: strings only, as they arrive from a form or a direct POST. */
export interface GameFormValues {
  title: string;
  sport: string;
  description: string;
  localDate: string;
  localTime: string;
  /** "" when the time is not ambiguous. */
  utcOffset: string;
  location: string;
  skillLevel: string;
  atmosphere: string;
  maxPlayers: string;
}

export const GAME_FORM_FIELDS = [
  "title",
  "sport",
  "description",
  "localDate",
  "localTime",
  "utcOffset",
  "location",
  "skillLevel",
  "atmosphere",
  "maxPlayers",
] as const satisfies readonly (keyof GameFormValues)[];

export type GameField = (typeof GAME_FORM_FIELDS)[number];
export type GameFieldErrors = Partial<Record<GameField, string[]>>;

const WHITESPACE = /^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g;

/** Same whitespace the database trims (app_private.trim_text). */
export function trimText(raw: string): string {
  return raw.replace(WHITESPACE, "");
}

/** Browsers submit textarea line breaks as CRLF; store LF so the limit matches what students see. */
export function normalizeDescription(raw: string): string {
  return trimText(raw.replace(/\r\n?/g, "\n"));
}

/** Browsers may send "16:00:00" for a time input; seconds are not part of a game time. */
function normalizeTime(raw: string): string {
  const t = raw.trim();
  return /^\d{2}:\d{2}:00(\.0+)?$/.test(t) ? t.slice(0, 5) : t;
}

export const CAPACITY_MESSAGE = `Enter a whole number from ${CAPACITY.min} to ${CAPACITY.max}.`;

export function belowAttendanceMessage(count: number): string {
  return `${count} ${count === 1 ? "player has" : "players have"} already joined (including you), so the maximum can't be lower than ${count}.`;
}

export interface ParseOptions {
  /** Trusted-enough "now" for an early future check; the database re-checks with its own clock. */
  now: Date;
  /** Current attendance when editing: capacity may not drop below it (D03). */
  minPlayers?: number;
}

export type ParseResult = { ok: true; value: GameInput; startsAt: Date } | { ok: false; fieldErrors: GameFieldErrors };

export function parseGameForm(values: GameFormValues, opts: ParseOptions): ParseResult {
  const errors: GameFieldErrors = {};
  const add = (field: GameField, message: string) => {
    errors[field] ??= [message];
  };

  const title = trimText(values.title);
  if (title.length === 0) add("title", "Enter a title.");
  else if (title.length > LIMITS.gameTitle.max) add("title", `Use ${LIMITS.gameTitle.max} characters or fewer.`);

  const description = normalizeDescription(values.description);
  if (description.length === 0) add("description", "Enter a description.");
  else if (description.length > LIMITS.gameDescription.max) add("description", `Use ${LIMITS.gameDescription.max} characters or fewer.`);

  const sport = isSport(values.sport) ? values.sport : null;
  if (!sport) add("sport", "Choose a sport from the list.");
  const location = isLocation(values.location) ? values.location : null;
  if (!location) add("location", "Choose a location from the list.");
  if (sport && location && !isSportOfferedAt(location, sport)) {
    add("location", `${sportLabel(sport)} isn't offered at ${locationLabel(location)}. Choose a location that offers it.`);
  }

  const skillLevel = isSkillLevel(values.skillLevel) ? values.skillLevel : null;
  if (!skillLevel) add("skillLevel", "Choose a skill level.");
  const atmosphere = isAtmosphere(values.atmosphere) ? values.atmosphere : null;
  if (!atmosphere) add("atmosphere", "Choose an atmosphere.");

  const rawMax = values.maxPlayers.trim();
  const maxPlayers = /^\d{1,3}$/.test(rawMax) ? Number(rawMax) : NaN;
  if (!Number.isInteger(maxPlayers) || maxPlayers < CAPACITY.min || maxPlayers > CAPACITY.max) add("maxPlayers", CAPACITY_MESSAGE);
  else if (opts.minPlayers !== undefined && maxPlayers < opts.minPlayers) add("maxPlayers", belowAttendanceMessage(opts.minPlayers));

  const localDate = values.localDate.trim();
  const localTime = normalizeTime(values.localTime);
  const rawOffset = values.utcOffset.trim();
  const dateOk = isCalendarDate(localDate);
  if (!dateOk) add("localDate", /^\d{4}-\d{2}-\d{2}$/.test(localDate) ? "Enter a real calendar date." : "Choose a date.");
  const timeOk = isClockTime(localTime);
  if (!timeOk) add("localTime", "Choose a start time.");
  let offset: UtcOffset | null = null;
  if (rawOffset !== "") {
    if (isUtcOffset(rawOffset)) offset = rawOffset;
    else add("utcOffset", "Choose PDT (UTC−7) or PST (UTC−8).");
  }

  let startsAt: Date | null = null;
  if (dateOk && timeOk && !errors.utcOffset) {
    const resolved = resolveCampusTime(localDate, localTime, offset);
    if (!resolved.ok) add(resolved.field, resolved.message);
    else if (localDate < campusToday(opts.now)) add("localDate", "Choose today or a later date.");
    else if (resolved.startsAt.getTime() <= opts.now.getTime()) add("localTime", "Choose a time in the future.");
    else {
      startsAt = resolved.startsAt;
      // Send the offset only when it's needed, so the request matches what the database expects.
      offset = resolved.ambiguous ? resolved.offset : null;
    }
  }

  if (Object.keys(errors).length > 0 || !sport || !location || !skillLevel || !atmosphere || !startsAt) {
    return { ok: false, fieldErrors: errors };
  }
  return {
    ok: true,
    startsAt,
    value: { title, sport, description, localDate, localTime, utcOffset: offset, location, skillLevel, atmosphere, maxPlayers },
  };
}

/** Form values for an existing game (edit form prefill). */
export function gameInputToFormValues(input: GameInput): GameFormValues {
  return {
    title: input.title,
    sport: input.sport,
    description: input.description,
    localDate: input.localDate,
    localTime: input.localTime,
    utcOffset: input.utcOffset ?? "",
    location: input.location,
    skillLevel: input.skillLevel,
    atmosphere: input.atmosphere,
    maxPlayers: String(input.maxPlayers),
  };
}

/** Database field names (snake_case wire format) → form field names. Unknown keys → "_form". */
const WIRE_TO_FORM: Record<string, GameField> = {
  title: "title",
  sport: "sport",
  description: "description",
  local_date: "localDate",
  local_time: "localTime",
  utc_offset: "utcOffset",
  timezone: "localTime",
  location: "location",
  skill_level: "skillLevel",
  atmosphere: "atmosphere",
  max_players: "maxPlayers",
};

export function wireFieldToFormField(name: string): GameField | "_form" {
  return WIRE_TO_FORM[name] ?? "_form";
}
