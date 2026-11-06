import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { resolveViewer, type AuthGateway, type Viewer } from "@/application/auth";
import { createAuthGateway } from "@/data/auth-gateway";
import { createServerDataClient } from "@/data/supabase-server";
import { signInHref } from "@/domain/auth-rules";

/**
 * Trusted session helpers (composition root for auth). Identity is always resolved here, on the
 * server, from the session cookie validated with Supabase Auth. Nothing in a form field, URL,
 * local storage or user metadata can change who the caller is or what role they have.
 *
 * Not cached across requests: each request (and each Server Action) re-validates the session, so a
 * signed-out or switched account never sees the previous student's data.
 */

export async function getAuthGateway(): Promise<AuthGateway> {
  return createAuthGateway(await createServerDataClient());
}

/** The caller for this request (deduplicated within one render). Never throws for a bad session. */
export const getViewer = cache(async (): Promise<Viewer> => {
  // Session checks compare token expiry with the current time, so they must run at request time,
  // never in a prerender (Cache Components: connection() before time-dependent work).
  await connection();
  try {
    return await resolveViewer(await getAuthGateway());
  } catch {
    // Missing config or Auth unreachable: behave as signed out; protected pages send people to sign-in.
    return { status: "visitor" };
  }
});

export type SignedInViewer = Exclude<Viewer, { status: "visitor" }>;

/** Protected pages/actions: a signed-in, confirmed @cpp.edu student, or a redirect to sign-in. */
export async function requireSignedIn(returnTo: string): Promise<SignedInViewer> {
  const viewer = await getViewer();
  if (viewer.status === "visitor") redirect(signInHref(returnTo));
  return viewer;
}

// ---------------------------------------------------------------------------------------------
// Password-recovery marker. Supabase records both confirmation and recovery links as "otp" sign-ins,
// so /reset-password can't tell them apart from the session alone. Verifying a recovery link sets
// this short-lived, httpOnly cookie bound to that user; the reset form requires it.
// ---------------------------------------------------------------------------------------------

const RECOVERY_COOKIE = "bp_recovery";
const RECOVERY_MAX_AGE_SECONDS = 15 * 60;

export async function markRecovery(userId: string): Promise<void> {
  (await cookies()).set(RECOVERY_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    // Browsers accept Secure cookies on http://localhost, so production builds can always set it.
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: RECOVERY_MAX_AGE_SECONDS,
  });
}

export async function hasRecoveryFor(userId: string): Promise<boolean> {
  return (await cookies()).get(RECOVERY_COOKIE)?.value === userId;
}

export async function clearRecovery(): Promise<void> {
  (await cookies()).delete(RECOVERY_COOKIE);
}

/** Belt and braces after sign-out: remove any Supabase auth cookie (sb-<project>-auth-token[.n]). */
export async function clearAuthCookies(): Promise<void> {
  const store = await cookies();
  for (const { name } of store.getAll()) {
    if (name.startsWith("sb-") && name.includes("-auth-token")) store.delete(name);
  }
}
