import { LIMITS } from "./vocabulary";

/**
 * Account rules shared by the forms, the application layer and the request proxy (D01/A01/A09/D07).
 * The database enforces the same email rule at the Auth boundary (hook + auth.users trigger); this
 * copy gives readable inline errors before a request is sent. It is a format check only: it does not
 * verify university identity and is not official CPP single sign-on.
 */

export const ELIGIBLE_EMAIL_DOMAIN = "cpp.edu";
export const EMAIL_MAX_LENGTH = 254;

/** Trim and lowercase (D01). */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Mirrors app_private.is_cpp_email: exactly one "@", a nonblank local part without whitespace and a
 * domain that is exactly cpp.edu (no subdomains, no suffix tricks such as cpp.edu.evil.com).
 */
export function isCppEmail(raw: string): boolean {
  return /^[^@\s]+@cpp\.edu$/.test(normalizeEmail(raw));
}

/** Inline validation message for a registration email, or null when eligible. */
export function emailProblem(raw: string): string | null {
  const email = normalizeEmail(raw);
  if (email === "") return "Enter your @cpp.edu email address.";
  if (email.length > EMAIL_MAX_LENGTH) return "That email address is too long.";
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return "Enter a valid email address, like bronco@cpp.edu.";
  if (!isCppEmail(email)) return "Use your @cpp.edu email address. Other domains, including subdomains, are not accepted.";
  return null;
}

/** A09: 8–72 characters. Length is counted the way Supabase Auth counts it (UTF-16 code units). */
export function passwordProblem(password: string): string | null {
  if (password.length < LIMITS.password.min) return `Use at least ${LIMITS.password.min} characters.`;
  if (password.length > LIMITS.password.max) return `Use at most ${LIMITS.password.max} characters.`;
  return null;
}

/** D06: display name 1–80 characters after trimming. */
export function displayNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (name === "") return "Enter the name other players will see.";
  if (name.length > LIMITS.displayName.max) return `Use at most ${LIMITS.displayName.max} characters.`;
  return null;
}

export const DEFAULT_AFTER_SIGN_IN = "/games";

/** Pages that must never be a post-sign-in destination (they would loop or reuse a one-time link). */
const NON_RETURN_PREFIXES = ["/sign-in", "/register", "/forgot-password", "/reset-password", "/auth/", "/api/"];

/**
 * D07: return only a safe local path. Rejects absolute and protocol-relative URLs, backslash tricks,
 * control characters and account pages; anything else falls back to the default.
 * `allowedOrigin` lets an absolute URL on this app's own origin (as Supabase echoes it back in email
 * links) be reduced to its path.
 */
export function safeNextPath(raw: unknown, allowedOrigin?: string, fallback: string = DEFAULT_AFTER_SIGN_IN): string {
  if (typeof raw !== "string" || raw === "" || raw.length > 2048) return fallback;
  const unsafe = /[\u0000-\u001f\u007f\\]/;
  if (unsafe.test(raw)) return fallback;
  // Also refuse the percent-encoded forms (and malformed encodings) so nothing downstream can decode them back.
  try {
    if (unsafe.test(decodeURIComponent(raw))) return fallback;
  } catch {
    return fallback;
  }

  let candidate = raw;
  if (!raw.startsWith("/")) {
    if (!allowedOrigin) return fallback;
    try {
      const url = new URL(raw);
      if (url.origin !== new URL(allowedOrigin).origin) return fallback;
      candidate = `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return fallback;
    }
  }
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return fallback;

  const base = "http://bronco.invalid";
  let parsed: URL;
  try {
    parsed = new URL(candidate, base);
  } catch {
    return fallback;
  }
  if (parsed.origin !== base) return fallback;
  const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  if (NON_RETURN_PREFIXES.some((prefix) => parsed.pathname === prefix.replace(/\/$/, "") || parsed.pathname.startsWith(prefix))) return fallback;
  return path;
}

/**
 * Routes that need a signed-in student (data-and-api-contracts.md "Page routes"). Public discovery
 * (/games, /games/[id]) stays open to visitors (A03). The page itself re-checks on the server; this
 * list only drives the early redirect in the request proxy.
 */
export function isProtectedPath(pathname: string): boolean {
  if (pathname === "/games/new") return true;
  if (/^\/games\/[^/]+\/(edit|room)(\/|$)/.test(pathname)) return true;
  return ["/my-games", "/profile", "/admin"].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Sign-in URL that returns to `path` afterwards. */
export function signInHref(path?: string | null): string {
  const next = safeNextPath(path ?? "", undefined, "");
  return next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in";
}

/** Where sign-out lands (the sign-in page with a "signed out" confirmation). */
export const SIGNED_OUT_PATH = "/sign-in?signed_out=1";
