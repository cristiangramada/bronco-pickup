import type { DiscoveryCard } from "./dto";
import { AppError, type ErrorCode } from "./errors";
import type { DiscoveryRepository } from "./ports";
import { neighbourCursors, pageAfter, resolveCursor } from "./keyset";
import { filtersFingerprint, PAGE_SIZE, type DiscoveryFilters } from "@/domain/discovery-rules";

/**
 * Discovery use case (FR-03, FR-04). Filtering, open-spot counting, sorting and paging all run in
 * the database (list_games) against committed rows; this layer only validates the page cursor
 * against the filters and turns the page edges into Previous/Next cursors.
 */

export interface DiscoveryPage {
  items: DiscoveryCard[];
  total: number;
  /** Opaque cursors for the neighbouring pages; null when there is none. */
  nextCursor: string | null;
  prevCursor: string | null;
  /** True when the URL had no (usable) cursor, i.e. this is the first page. */
  isFirstPage: boolean;
}

export type DiscoveryResult =
  | {
      ok: true;
      page: DiscoveryPage;
      /** The URL's cursor was malformed or belonged to other filters; the first page is shown instead. */
      cursorReset: boolean;
    }
  | { ok: false; code: ErrorCode; message: string };

export const DISCOVERY_ERROR_MESSAGE = "We couldn't load games right now. Check your connection and try again.";

export async function discoverGames(
  repo: DiscoveryRepository,
  filters: DiscoveryFilters,
  cursorText: string | null,
  limit: number = PAGE_SIZE,
): Promise<DiscoveryResult> {
  const fingerprint = filtersFingerprint(filters);
  const { cursor, reset } = resolveCursor(cursorText, fingerprint);
  try {
    const result = await repo.listGames(filters, { limit, after: pageAfter(cursor) });
    return {
      ok: true,
      cursorReset: reset,
      page: { items: result.items, total: result.total, ...neighbourCursors(cursor, result, fingerprint), isFirstPage: cursor === null },
    };
  } catch (err) {
    const code: ErrorCode = err instanceof AppError ? err.code : "INTERNAL";
    return { ok: false, code, message: DISCOVERY_ERROR_MESSAGE };
  }
}
