"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Contract: "counts and details may change between requests; refresh … on focus". When the tab
 * becomes visible again, re-render the page from the server (committed counts and status), at most
 * once per `minIntervalMs`.
 */
export function RefreshOnFocus({ minIntervalMs = 15_000 }: { minIntervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const onReturn = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < minIntervalMs) return;
      last = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [router, minIntervalMs]);
  return null;
}
