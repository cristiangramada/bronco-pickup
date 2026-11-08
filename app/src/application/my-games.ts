import type { MyGameCard } from "./dto";
import { AppError, type ErrorCode } from "./errors";
import { neighbourCursors, pageAfter, resolveCursor } from "./keyset";
import type { MyGamesRepository } from "./ports";
import { PAGE_SIZE } from "@/domain/discovery-rules";
import { myGamesFingerprint, type MyGamesView } from "@/domain/my-games-rules";

/**
 * My Games use case (FR-11): the signed-in student's upcoming hosted and joined games. The schedule
 * is derived in the database on every call (list_my_games: own membership rows UNION own hosted
 * games, active and not started, discovery order), so it always matches the committed rows that
 * game details and discovery read. This layer only checks the page cursor and names the outcome.
 */

export interface MyGamesPage {
  view: MyGamesView;
  items: MyGameCard[];
  total: number;
  counts: Record<MyGamesView, number>;
  nextCursor: string | null;
  prevCursor: string | null;
  isFirstPage: boolean;
}

export type MyGamesResult =
  | { ok: true; page: MyGamesPage; cursorReset: boolean }
  | {
      ok: false;
      /** signed_out: the session ended; forbidden: the account can't use My Games; error: anything else (retry). */
      kind: "signed_out" | "forbidden" | "error";
      code: ErrorCode;
      message: string;
    };

export const MY_GAMES_ERROR_MESSAGE = "We couldn't load your games right now. Check your connection and try again.";
export const MY_GAMES_SIGNED_OUT_MESSAGE = "Your session has ended. Sign in again to see your games.";

export async function loadMyGames(
  repo: MyGamesRepository,
  view: MyGamesView,
  cursorText: string | null,
  limit: number = PAGE_SIZE,
): Promise<MyGamesResult> {
  const fingerprint = myGamesFingerprint(view);
  const { cursor, reset } = resolveCursor(cursorText, fingerprint);
  try {
    const result = await repo.listMyGames(view, { limit, after: pageAfter(cursor) });
    return {
      ok: true,
      cursorReset: reset,
      page: {
        view,
        items: result.items,
        total: result.total,
        counts: result.counts,
        ...neighbourCursors(cursor, result, fingerprint),
        isFirstPage: cursor === null,
      },
    };
  } catch (err) {
    const code: ErrorCode = err instanceof AppError ? err.code : "INTERNAL";
    if (code === "UNAUTHENTICATED") return { ok: false, kind: "signed_out", code, message: MY_GAMES_SIGNED_OUT_MESSAGE };
    if (code === "FORBIDDEN") {
      // The database's own reason (unconfirmed or banned account, missing profile) is safe to show.
      return { ok: false, kind: "forbidden", code, message: err instanceof AppError ? err.message : MY_GAMES_ERROR_MESSAGE };
    }
    return { ok: false, kind: "error", code, message: MY_GAMES_ERROR_MESSAGE };
  }
}
