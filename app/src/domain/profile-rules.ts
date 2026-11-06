import { displayNameProblem } from "./auth-rules";
import { LIMITS, PROFILE_SKILL_LEVELS, SPORT_IDS, isProfileSkillLevel, isSport, sportLabel, type ProfileSkillLevel, type Sport } from "./vocabulary";

/**
 * Profile rules (FR-02, D06, A08). Mirrors the database checks on public.profiles (length limits,
 * known sports, skill map keys ⊆ preferred sports) so students get clear messages before a save;
 * the database still enforces all of them.
 *
 * Skill levels are per sport (the requirement's plural "skill levels"): every preferred sport has
 * exactly one level. Role and the authentication email are never part of the editable profile.
 */

export type SkillMap = Partial<Record<Sport, ProfileSkillLevel>>;

export interface ProfileEdit {
  displayName: string;
  bio: string;
  preferredSports: Sport[];
  skillLevels: SkillMap;
}

/** Raw form values: strings only, as they arrive from a form or a direct POST. */
export interface ProfileEditInput {
  displayName: string;
  bio: string;
  sports: string[];
  /** Keyed by sport id. Entries for sports that are not selected are ignored. */
  skills: Record<string, string>;
}

export type ProfileFieldErrors = Record<string, string[]>;

/** Field name used for one sport's skill select, e.g. skill_tennis. */
export function skillFieldName(sport: Sport): string {
  return `skill_${sport}`;
}

/**
 * Same whitespace the database trims (app_private.trim_text). Browsers submit textarea line breaks
 * as CRLF; they are stored as LF so the 500-character limit matches what the student sees.
 */
export function normalizeBio(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, "");
}

export function bioProblem(bio: string): string | null {
  if (bio.length > LIMITS.bio.max) return `Use at most ${LIMITS.bio.max} characters.`;
  return null;
}

export function parseProfileEdit(input: ProfileEditInput): { ok: true; value: ProfileEdit } | { ok: false; fieldErrors: ProfileFieldErrors } {
  const fieldErrors: ProfileFieldErrors = {};
  const displayName = input.displayName.trim();
  const bio = normalizeBio(input.bio);

  const nameProblem = displayNameProblem(displayName);
  if (nameProblem) fieldErrors.displayName = [nameProblem];
  const bioIssue = bioProblem(bio);
  if (bioIssue) fieldErrors.bio = [bioIssue];

  const requested = new Set(input.sports);
  if ([...requested].some((s) => !isSport(s))) fieldErrors.sports = ["Choose sports from the list."];
  // Canonical order, no duplicates.
  const preferredSports = SPORT_IDS.filter((s) => requested.has(s));

  const skillLevels: SkillMap = {};
  for (const sport of preferredSports) {
    const level = input.skills[sport];
    if (isProfileSkillLevel(level)) skillLevels[sport] = level;
    else fieldErrors[skillFieldName(sport)] = [`Choose your level for ${sportLabel(sport)}.`];
  }

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, value: { displayName, bio, preferredSports, skillLevels } };
}

/** Read a stored skill map defensively (unknown keys/values are dropped, never shown). */
export function readSkillMap(raw: unknown, preferredSports: readonly string[]): SkillMap {
  const out: SkillMap = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const sport of preferredSports) {
    if (!isSport(sport)) continue;
    const level = (raw as Record<string, unknown>)[sport];
    if (isProfileSkillLevel(level)) out[sport] = level;
  }
  return out;
}

export const profileSkillLabel = (level: ProfileSkillLevel): string => PROFILE_SKILL_LEVELS.find((l) => l.id === level)?.label ?? level;

/** Initials for the avatar fallback: first letters of the first two words ("Maya Rodriguez" → "MR"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? [...words[0]].slice(0, 1) : [[...words[0]][0], [...words[words.length - 1]][0]];
  return letters.join("").toUpperCase();
}
