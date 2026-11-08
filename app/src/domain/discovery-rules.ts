import { isCalendarDate } from "./campus-local-time";
import {
  isAtmosphere,
  isLocation,
  isSkillLevel,
  isSport,
  LIMITS,
  type Atmosphere,
  type Location,
  type SkillLevel,
  type Sport,
} from "./vocabulary";

/**
 * Discovery query rules (FR-03 search, FR-04 filters). Pure and shared by the server page, the filter
 * form in the browser and the tests. The database function public.list_games applies the same rules
 * again against committed rows; this module only decides what a URL means.
 *
 * URL state: /games?q=&sport=&date=&location=&skill=&atmosphere=&availability=open&cursor=
 * Unset filters are left out of the URL, so a cleared search is plain /games.
 */

export type Availability = "all" | "open";

export interface DiscoveryFilters {
  /** Normalized search text (whitespace collapsed, trimmed); "" = no search. */
  q: string;
  sport: Sport | null;
  /** Campus date YYYY-MM-DD (D04): campus midnight to the next campus midnight. */
  date: string | null;
  location: Location | null;
  skill: SkillLevel | null;
  atmosphere: Atmosphere | null;
  /** "open" = only games with at least one open spot (FR-04 available capacity). */
  availability: Availability;
}

export const EMPTY_FILTERS: DiscoveryFilters = {
  q: "",
  sport: null,
  date: null,
  location: null,
  skill: null,
  atmosphere: null,
  availability: "all",
};

/** Contract: limit default 20, maximum 50. */
export const PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;
/** list_games refuses more words than this. */
export const MAX_SEARCH_WORDS = 10;

export type DiscoveryParam = "q" | "sport" | "date" | "location" | "skill" | "atmosphere" | "availability" | "cursor";

export const PARAM_LABELS: Record<DiscoveryParam, string> = {
  q: "Search",
  sport: "Sport",
  date: "Date",
  location: "Location",
  skill: "Skill level",
  atmosphere: "Atmosphere",
  availability: "Availability",
  cursor: "Page",
};

/** Search normalization: whitespace runs (tabs, newlines, NBSP) become one space; trimmed. Case is kept for display. */
export function normalizeSearch(raw: string): string {
  return raw.replace(/\s+/gu, " ").trim();
}

/** The distinct lower-case words list_games matches (each must appear in title, sport or location). */
export function searchTerms(q: string): string[] {
  const words = normalizeSearch(q).toLowerCase().split(" ").filter(Boolean);
  return [...new Set(words)];
}

/**
 * A08 "All levels" rule, shared with app_private.skill_filter_matches:
 * a specific level also matches games open to all levels; "All levels" matches only those games.
 */
export function skillFilterMatches(filter: SkillLevel | null, gameSkill: SkillLevel): boolean {
  if (filter === null || gameSkill === filter) return true;
  return filter !== "all_levels" && gameSkill === "all_levels";
}

export type SearchParamsInput = Record<string, string | string[] | undefined>;

export interface ParsedDiscoveryQuery {
  filters: DiscoveryFilters;
  /** Raw cursor text (validated against the filters by the application layer). */
  cursor: string | null;
  /** Parameters whose values were refused; they are not applied. */
  invalid: DiscoveryParam[];
}

/** Read the discovery URL. Unknown values are refused (listed in `invalid`), never guessed. */
export function parseDiscoveryParams(params: SearchParamsInput): ParsedDiscoveryQuery {
  const invalid: DiscoveryParam[] = [];
  const filters: DiscoveryFilters = { ...EMPTY_FILTERS };

  const read = (name: DiscoveryParam): string | null => {
    const value = params[name];
    if (value === undefined) return null;
    if (Array.isArray(value)) {
      invalid.push(name);
      return null;
    }
    return value === "" ? null : value;
  };

  const q = read("q");
  if (q !== null) {
    const normalized = normalizeSearch(q);
    if (normalized.length > LIMITS.searchQuery.max || searchTerms(normalized).length > MAX_SEARCH_WORDS) invalid.push("q");
    else filters.q = normalized;
  }

  const sport = read("sport");
  if (sport !== null) {
    if (isSport(sport)) filters.sport = sport;
    else invalid.push("sport");
  }

  const date = read("date");
  if (date !== null) {
    if (isCalendarDate(date) && date.length === 10) filters.date = date;
    else invalid.push("date");
  }

  const location = read("location");
  if (location !== null) {
    if (isLocation(location)) filters.location = location;
    else invalid.push("location");
  }

  const skill = read("skill");
  if (skill !== null) {
    if (isSkillLevel(skill)) filters.skill = skill;
    else invalid.push("skill");
  }

  const atmosphere = read("atmosphere");
  if (atmosphere !== null) {
    if (isAtmosphere(atmosphere)) filters.atmosphere = atmosphere;
    else invalid.push("atmosphere");
  }

  const availability = read("availability");
  if (availability !== null) {
    if (availability === "open" || availability === "all") filters.availability = availability;
    else invalid.push("availability");
  }

  const cursor = read("cursor");
  return { filters, cursor: cursor !== null && cursor.length <= 300 ? cursor : null, invalid };
}

/** Canonical URL search string for filters (fixed order, unset filters omitted). */
export function filtersToSearchParams(filters: DiscoveryFilters, cursor?: string | null): URLSearchParams {
  const out = new URLSearchParams();
  const q = normalizeSearch(filters.q);
  if (q) out.set("q", q);
  if (filters.sport) out.set("sport", filters.sport);
  if (filters.date) out.set("date", filters.date);
  if (filters.location) out.set("location", filters.location);
  if (filters.skill) out.set("skill", filters.skill);
  if (filters.atmosphere) out.set("atmosphere", filters.atmosphere);
  if (filters.availability === "open") out.set("availability", "open");
  if (cursor) out.set("cursor", cursor);
  return out;
}

/** /games URL for filters (and optionally a page cursor). */
export function discoveryHref(filters: DiscoveryFilters, cursor?: string | null): string {
  const qs = filtersToSearchParams(filters, cursor).toString();
  return qs ? `/games?${qs}` : "/games";
}

export function hasActiveFilters(filters: DiscoveryFilters): boolean {
  return filtersToSearchParams(filters).toString() !== "";
}

/** Filters set in the collapsible panel (everything except search and sport chips). */
export function panelFilterCount(filters: DiscoveryFilters): number {
  return [filters.sport, filters.date, filters.location, filters.skill, filters.atmosphere, filters.availability === "open" ? "open" : null].filter(Boolean).length;
}

/**
 * Query identity for cursors (contract: "cursor includes sort tuple and query identity"), so a page
 * link can't be replayed against other filters. FNV-1a over the canonical query; not a secret.
 */
export function filtersFingerprint(filters: DiscoveryFilters): string {
  return fingerprintOf(filtersToSearchParams({ ...filters, q: filters.q.toLowerCase() }).toString());
}

/** 8 hex characters of FNV-1a over a canonical query string (cursor "query identity"). */
export function fingerprintOf(canonical: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export type PageDirection = "next" | "prev";

/** Keyset position: the exact database starts_at text and id of the boundary game. */
export interface SortKey {
  startsAt: string;
  id: string;
}

export interface DiscoveryCursor extends SortKey {
  direction: PageDirection;
  fingerprint: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;

function toBase64Url(text: string): string {
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): string | null {
  if (!B64URL_RE.test(text)) return null;
  try {
    return atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
}

/** Opaque page cursor: v1.<n|p>.<base64url starts_at>.<id>.<fingerprint>. */
export function encodeCursor(cursor: DiscoveryCursor): string {
  return ["v1", cursor.direction === "next" ? "n" : "p", toBase64Url(cursor.startsAt), cursor.id, cursor.fingerprint].join(".");
}

/** Null for anything that isn't a well-formed cursor. */
export function decodeCursor(text: string): DiscoveryCursor | null {
  const parts = text.split(".");
  if (parts.length !== 5 || parts[0] !== "v1" || (parts[1] !== "n" && parts[1] !== "p")) return null;
  const startsAt = fromBase64Url(parts[2]);
  if (startsAt === null || startsAt.length > 40 || !/^[0-9T:.+\- ]+$/.test(startsAt) || Number.isNaN(Date.parse(startsAt))) return null;
  if (!UUID_RE.test(parts[3]) || !/^[0-9a-f]{8}$/.test(parts[4])) return null;
  return { direction: parts[1] === "n" ? "next" : "prev", startsAt, id: parts[3], fingerprint: parts[4] };
}
