/**
 * Controlled vocabularies and field limits.
 * Source: docs/decision-log.md D03 and D06 — proposed implementation defaults, not instructor requirements.
 * The database (Stage 2) must enforce the same values; keep them in sync.
 */

export const SPORTS = ["Tennis", "Basketball", "Soccer", "Volleyball", "Badminton"] as const;
export type Sport = (typeof SPORTS)[number];

export const SKILL_LEVELS = ["Beginner", "Intermediate", "All levels"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const ATMOSPHERES = ["Casual", "Competitive"] as const;
export type Atmosphere = (typeof ATMOSPHERES)[number];

/** Demo labels from the UI reference; need campus validation and imply no facility reservation. */
export const LOCATIONS = [
  "BRIC Courts",
  "Kellogg Courts",
  "University Quad",
  "Bronco Recreation Field",
  "Activity Center",
] as const;
export type Location = (typeof LOCATIONS)[number];

export const CAPACITY = { min: 2, max: 30 } as const;

export const LIMITS = {
  displayName: { min: 1, max: 80 },
  bio: { min: 0, max: 500 },
  gameTitle: { min: 1, max: 120 },
  gameDescription: { min: 1, max: 2000 },
  message: { min: 1, max: 2000 },
  reportReason: { min: 1, max: 1000 },
  searchQuery: { min: 0, max: 100 },
} as const;

/** Campus timezone (D04). Times are stored in UTC and displayed in this zone. */
export const CAMPUS_TIME_ZONE = "America/Los_Angeles";

export function isSport(value: unknown): value is Sport {
  return typeof value === "string" && (SPORTS as readonly string[]).includes(value);
}
export function isSkillLevel(value: unknown): value is SkillLevel {
  return typeof value === "string" && (SKILL_LEVELS as readonly string[]).includes(value);
}
export function isAtmosphere(value: unknown): value is Atmosphere {
  return typeof value === "string" && (ATMOSPHERES as readonly string[]).includes(value);
}
export function isLocation(value: unknown): value is Location {
  return typeof value === "string" && (LOCATIONS as readonly string[]).includes(value);
}
