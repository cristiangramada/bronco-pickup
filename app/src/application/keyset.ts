import { decodeCursor, encodeCursor, type DiscoveryCursor, type PageDirection, type SortKey } from "@/domain/discovery-rules";

/**
 * Keyset paging shared by discovery and My Games: both list (starts_at, id) ascending, and both use
 * opaque cursors carrying the boundary row plus a query fingerprint ("query identity").
 */

export interface ResolvedCursor {
  cursor: DiscoveryCursor | null;
  /** The URL had a cursor, but it was malformed or belonged to another query: start from page 1. */
  reset: boolean;
}

export function resolveCursor(cursorText: string | null, fingerprint: string): ResolvedCursor {
  if (!cursorText) return { cursor: null, reset: false };
  const cursor = decodeCursor(cursorText);
  if (!cursor || cursor.fingerprint !== fingerprint) return { cursor: null, reset: true };
  return { cursor, reset: false };
}

/** What a repository needs from a resolved cursor. */
export function pageAfter(cursor: DiscoveryCursor | null): (SortKey & { direction: PageDirection }) | null {
  return cursor ? { direction: cursor.direction, startsAt: cursor.startsAt, id: cursor.id } : null;
}

/** Previous/Next cursors for a page, from its edges and the database's has-more flag. */
export function neighbourCursors(
  cursor: DiscoveryCursor | null,
  page: { edges: { first: SortKey; last: SortKey } | null; hasMore: boolean },
  fingerprint: string,
): { nextCursor: string | null; prevCursor: string | null } {
  const { edges, hasMore } = page;
  if (!edges) return { nextCursor: null, prevCursor: null };
  const make = (direction: PageDirection, key: SortKey) => encodeCursor({ direction, ...key, fingerprint });
  if (!cursor || cursor.direction === "next") {
    // Forward: more after this page only if the database said so; anything before exists once we paged.
    return { nextCursor: hasMore ? make("next", edges.last) : null, prevCursor: cursor ? make("prev", edges.first) : null };
  }
  // Backward: we came from a later page, so a next page exists; earlier ones only if reported.
  return { nextCursor: make("next", edges.last), prevCursor: hasMore ? make("prev", edges.first) : null };
}
