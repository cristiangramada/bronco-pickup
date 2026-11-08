/**
 * Full page loads (never client navigations) after the signed-in account changes. With Cache
 * Components, Next.js keeps visited pages mounted but hidden (React Activity), so only a full load
 * guarantees that nothing the previous account rendered stays in the tab.
 *
 * Only the first full load counts: once one has started, a later request (AuthSync's safety-net
 * reload of the current URL, or the sign-in page and the sign-in form both continuing) is ignored,
 * so the page that was chosen first is the one that loads.
 */
let started = false;

// A document the browser restores from its back/forward cache is live again: allow full loads.
if (typeof window !== "undefined") {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) started = false;
  });
}

export const fullLoad = {
  /** Load a local path as a new document (ignored if a full load already started). */
  assign(path: string): void {
    if (started) return;
    started = true;
    window.location.assign(path);
  },
  /** Reload the current URL as a new document, unless another full load already started. */
  reloadCurrent(): void {
    if (started) return;
    started = true;
    window.location.replace(window.location.href);
  },
  started(): boolean {
    return started;
  },
};
