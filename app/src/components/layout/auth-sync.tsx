"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const KEY = "bp:auth";

/** D07: drop any account-specific data kept in this tab (keys prefixed "bp:"). */
export function clearPrivateClientState() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("bp:")) sessionStorage.removeItem(key);
  } catch {
    // Storage unavailable (privacy mode): nothing to clear.
  }
}

/**
 * Keeps open tabs honest when the account changes in another tab (sign-out, or signing in as a
 * different student). Each tab records which account its server render was for; when another tab
 * records a different one, this tab clears private client state and re-renders from the server,
 * which re-validates the session cookie. `accountKey` is an opaque user id or "visitor".
 */
export function AuthSync({ accountKey }: { accountKey: string }) {
  const router = useRouter();
  useEffect(() => {
    let previous: string | null = null;
    try {
      previous = localStorage.getItem(KEY);
      localStorage.setItem(KEY, accountKey);
    } catch {
      return;
    }
    if (previous !== null && previous !== accountKey) clearPrivateClientState();

    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY && event.newValue !== null && event.newValue !== accountKey) {
        clearPrivateClientState();
        router.refresh();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [accountKey, router]);
  return null;
}
