"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { fullLoad } from "@/lib/full-load";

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
 * The account this document has rendered for so far. Module scope, so it lives exactly as long as
 * the loaded page (every layout's AuthSync shares it) and resets on a full load.
 */
let documentAccount: string | null = null;

/**
 * Keeps open tabs honest when the account changes (sign-out, or signing in as a different
 * student), in this tab or another one.
 *
 *  - Same tab: sign-in, email links and sign-out already end in a full page load (lib/full-load).
 *    This is the safety net for any other way the account changes inside one document: with Cache
 *    Components, Next.js keeps visited pages mounted but hidden (React Activity), so the previous
 *    account's pages (My Games, profile) would stay in the DOM. The tab clears private client state
 *    and reloads the current URL, unless a full load has already started.
 *  - Other tabs: each tab records its account in localStorage; when another tab records a different
 *    one, this tab re-renders from the server (which re-validates the cookie), and the same-tab rule
 *    above then reloads it for the new account.
 *
 * `accountKey` is an opaque user id or "visitor".
 */
export function AuthSync({ accountKey }: { accountKey: string }) {
  const router = useRouter();
  useEffect(() => {
    const changedInThisDocument = documentAccount !== null && documentAccount !== accountKey;
    documentAccount = accountKey;
    if (changedInThisDocument) {
      try {
        localStorage.setItem(KEY, accountKey);
      } catch {
        // Storage unavailable: the reload below still drops this document's state.
      }
      clearPrivateClientState();
      // Deferred one task: a form that caused the change (sign-in, email link) loads its own next
      // page in an effect of this same commit, and that load must win over reloading this URL.
      window.setTimeout(() => fullLoad.reloadCurrent(), 0);
      return;
    }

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
