"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";

/** Per-tab memory of the last discovery URL ("bp:" keys are cleared when the account changes, D07). */
const KEY = "bp:discovery:last";

function save(search: string) {
  try {
    sessionStorage.setItem(KEY, search);
  } catch {
    // Storage unavailable: "Back to games" falls back to /games.
  }
}

/**
 * Remembers the current /games search so a details page can link back to the same results. Saved on
 * render and again when a game link is followed: right after sign-in the layout clears "bp:" keys
 * once (account changed), after this page's first effect has run.
 */
export function RememberDiscoverySearch({ search }: { search: string }) {
  useEffect(() => {
    save(search);
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href^='/games/']") : null;
      if (link) save(search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [search]);
  return null;
}

function safeSearch(value: string | null): string {
  // Only our own canonical query strings (no scheme, host or path can sneak in).
  return value && /^[A-Za-z0-9_\-.~%+=&]*$/.test(value) ? value : "";
}

/** "Back to games" with the filters the student last used in this tab. */
export function BackToGames() {
  const [search, setSearch] = useState("");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage only exists in the browser
      setSearch(safeSearch(sessionStorage.getItem(KEY)));
    } catch {
      setSearch("");
    }
  }, []);
  return (
    <Link href={search ? `/games?${search}` : "/games"} className="mb-4 inline-flex min-h-11 items-center gap-2 font-bold text-brand hover:underline">
      <Icon name="back" /> Back to games
    </Link>
  );
}
