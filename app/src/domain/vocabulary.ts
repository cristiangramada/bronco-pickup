/**
 * Controlled vocabularies and field limits.
 * Sources (proposed implementation defaults / team decisions, not instructor requirements):
 * docs/decision-log.md D03, D06 and amendments A04 (capacity), A07 (locations and sports), A08 (skill).
 *
 * The database is the authority: sports/locations/location_sports are reference tables seeded by
 * app/supabase/migrations/20261105000100_reference_data.sql, and skill/atmosphere are CHECK
 * constraints. tests/db/reference-data.test.ts fails if this file and the database drift apart.
 * Ids are stable machine values; labels can be corrected with a small migration.
 */

export const SPORTS = [
  { id: "basketball", label: "Basketball" },
  { id: "volleyball", label: "Volleyball" },
  { id: "indoor_soccer", label: "Indoor Soccer" },
  { id: "soccer", label: "Soccer" },
  { id: "badminton", label: "Badminton" },
  { id: "pickleball", label: "Pickleball" },
  { id: "racquetball", label: "Racquetball" },
  { id: "squash", label: "Squash" },
  { id: "rock_climbing", label: "Rock Climbing" },
  { id: "swimming", label: "Swimming" },
  { id: "tennis", label: "Tennis" },
  { id: "flag_football", label: "Flag Football" },
  { id: "frisbee", label: "Frisbee" },
] as const;
export type Sport = (typeof SPORTS)[number]["id"];

/** Demo labels from the owner (A07); they imply no facility access or reservation. */
export const LOCATIONS = [
  { id: "bric", label: "BRIC" },
  { id: "tennis_courts", label: "Tennis Courts" },
  { id: "auxiliary_athletics_field", label: "Auxiliary Athletics Field" },
  { id: "bronco_commons", label: "Bronco Commons" },
] as const;
export type Location = (typeof LOCATIONS)[number]["id"];

/** A07: which sports each location offers. Enforced by a database foreign key on games. */
export const LOCATION_SPORTS: Record<Location, readonly Sport[]> = {
  bric: ["basketball", "volleyball", "indoor_soccer", "badminton", "pickleball", "racquetball", "squash", "rock_climbing", "swimming"],
  tennis_courts: ["tennis", "pickleball"],
  auxiliary_athletics_field: ["soccer", "flag_football", "frisbee"],
  bronco_commons: ["badminton", "soccer", "flag_football", "frisbee"],
};

/** A08: game skill level. */
export const SKILL_LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
  { id: "all_levels", label: "All levels" },
] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number]["id"];

/** A08: a student's skill in one preferred sport (no "All levels"). */
export const PROFILE_SKILL_LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
] as const;
export type ProfileSkillLevel = (typeof PROFILE_SKILL_LEVELS)[number]["id"];

export const ATMOSPHERES = [
  { id: "casual", label: "Casual" },
  { id: "competitive", label: "Competitive" },
] as const;
export type Atmosphere = (typeof ATMOSPHERES)[number]["id"];

export const CAPACITY = { min: 2, max: 30 } as const;

export const LIMITS = {
  displayName: { min: 1, max: 80 },
  bio: { min: 0, max: 500 },
  gameTitle: { min: 1, max: 120 },
  gameDescription: { min: 1, max: 2000 },
  message: { min: 1, max: 2000 },
  reportReason: { min: 1, max: 1000 },
  searchQuery: { min: 0, max: 100 },
  /**
   * A09 (amends A02): 8–72 characters. Supabase Auth rejects passwords longer than 72 characters
   * (bcrypt), verified locally in Stage 2.
   */
  password: { min: 8, max: 72 },
} as const;

/** Campus timezone (D04). Times are stored in UTC and displayed in this zone. */
export const CAMPUS_TIME_ZONE = "America/Los_Angeles";

type Entry = { readonly id: string; readonly label: string };

function idsOf<T extends readonly Entry[]>(list: T): readonly T[number]["id"][] {
  return list.map((e) => e.id);
}

function labelLookup<T extends readonly Entry[]>(list: T): (id: T[number]["id"]) => string {
  const map = new Map<string, string>(list.map((e) => [e.id, e.label]));
  return (id) => map.get(id) ?? id;
}

function guard<T extends readonly Entry[]>(list: T): (value: unknown) => value is T[number]["id"] {
  const ids = new Set<string>(idsOf(list));
  return (value): value is T[number]["id"] => typeof value === "string" && ids.has(value);
}

export const SPORT_IDS = idsOf(SPORTS);
export const LOCATION_IDS = idsOf(LOCATIONS);

export const isSport = guard(SPORTS);
export const isLocation = guard(LOCATIONS);
export const isSkillLevel = guard(SKILL_LEVELS);
export const isProfileSkillLevel = guard(PROFILE_SKILL_LEVELS);
export const isAtmosphere = guard(ATMOSPHERES);

export const sportLabel = labelLookup(SPORTS);
export const locationLabel = labelLookup(LOCATIONS);
export const skillLevelLabel = labelLookup(SKILL_LEVELS);
export const atmosphereLabel = labelLookup(ATMOSPHERES);

/** A07: true when the location offers the sport. */
export function isSportOfferedAt(location: Location, sport: Sport): boolean {
  return LOCATION_SPORTS[location].includes(sport);
}

/** Sports offered at a location, in the canonical sport order. */
export function sportsAt(location: Location): Sport[] {
  return SPORT_IDS.filter((s) => LOCATION_SPORTS[location].includes(s));
}
