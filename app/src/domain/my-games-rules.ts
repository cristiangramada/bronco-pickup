import { fingerprintOf, type SearchParamsInput } from "./discovery-rules";

/**
 * My Games URL rules (FR-11). The page has two views from the UI reference: Upcoming (everything the
 * student organizes or has joined) and Hosting (only what they organize). The view and the page
 * cursor live in the URL, like discovery, so links, reloads and Back keep them.
 */

export const MY_GAMES_VIEWS = ["upcoming", "hosting"] as const;
export type MyGamesView = (typeof MY_GAMES_VIEWS)[number];

export const MY_GAMES_VIEW_LABELS: Record<MyGamesView, string> = { upcoming: "Upcoming", hosting: "Hosting" };

export interface ParsedMyGamesQuery {
  view: MyGamesView;
  /** Raw cursor text (validated against the view by the application layer). */
  cursor: string | null;
  /** True when the URL named a view that doesn't exist (Upcoming is shown instead). */
  invalidView: boolean;
}

function isView(value: string): value is MyGamesView {
  return (MY_GAMES_VIEWS as readonly string[]).includes(value);
}

/** Read the My Games URL. An unknown view falls back to Upcoming and is reported, never guessed. */
export function parseMyGamesParams(params: SearchParamsInput): ParsedMyGamesQuery {
  const one = (name: string): string | null | "invalid" => {
    const value = params[name];
    if (value === undefined || value === "") return null;
    return Array.isArray(value) ? "invalid" : value;
  };
  const rawView = one("view");
  const view: MyGamesView = rawView !== null && rawView !== "invalid" && isView(rawView) ? rawView : "upcoming";
  const rawCursor = one("cursor");
  return {
    view,
    cursor: rawCursor !== null && rawCursor !== "invalid" && rawCursor.length <= 300 ? rawCursor : null,
    invalidView: rawView !== null && view !== rawView,
  };
}

/** Canonical link for a view (Upcoming has no parameter) and an optional page cursor. */
export function myGamesHref(view: MyGamesView, cursor?: string | null): string {
  const params = new URLSearchParams();
  if (view !== "upcoming") params.set("view", view);
  if (cursor) params.set("cursor", cursor);
  const search = params.toString();
  return search ? `/my-games?${search}` : "/my-games";
}

/** Cursor query identity: a page link from one view can't be replayed against the other. */
export function myGamesFingerprint(view: MyGamesView): string {
  return fingerprintOf(`my-games:${view}`);
}
