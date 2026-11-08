"use server";

import { redirect } from "next/navigation";
import {
  changePassword,
  register,
  requestPasswordReset,
  resendConfirmation,
  signIn,
  type EmailLinkType,
  type FormResult,
} from "@/application/auth";
import { AppError } from "@/application/errors";
import { getSiteUrl } from "@/config/env.public";
import { safeNextPath, SIGNED_OUT_PATH } from "@/domain/auth-rules";
import { clearAuthCookies, clearRecovery, getAuthGateway, getViewer, hasRecoveryFor, markRecovery } from "@/server/session";

/**
 * Server Actions for the account forms. Next.js only accepts them as same-origin POSTs (Origin is
 * checked against Host), which is the CSRF protection for the cookie session. Each action derives
 * identity from the session itself; no action accepts a user id. Passwords are read from the form,
 * handed to Supabase Auth and dropped; they are never logged or returned.
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function unavailable(): FormResult {
  return { ok: false, message: "Accounts are unavailable right now. Try again shortly.", code: "UNAVAILABLE" };
}

function siteLink(path: string): string {
  return new URL(path, getSiteUrl()).toString();
}

async function gatewayOrNull() {
  try {
    return await getAuthGateway();
  } catch {
    return null;
  }
}

export async function registerAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const gateway = await gatewayOrNull();
  if (!gateway) return unavailable();
  const next = safeNextPath(text(formData, "next"));
  return register(
    gateway,
    {
      displayName: text(formData, "displayName"),
      email: text(formData, "email"),
      password: text(formData, "password"),
      confirmPassword: text(formData, "confirmPassword"),
    },
    siteLink(next),
  );
}

export async function signInAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const gateway = await gatewayOrNull();
  if (!gateway) return unavailable();
  const result = await signIn(gateway, { email: text(formData, "email"), password: text(formData, "password") });
  if (!result.ok) return result;
  await clearRecovery();
  // The account changed, so the form loads the next page as a full page load (see FormResult).
  return { ok: true, message: "You're signed in.", continueTo: safeNextPath(text(formData, "next")) };
}

export async function resendConfirmationAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const gateway = await gatewayOrNull();
  if (!gateway) return unavailable();
  return resendConfirmation(gateway, text(formData, "email"), siteLink(safeNextPath(text(formData, "next"))));
}

export async function forgotPasswordAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const gateway = await gatewayOrNull();
  if (!gateway) return unavailable();
  return requestPasswordReset(gateway, text(formData, "email"), siteLink("/reset-password"));
}

/** Second step of an email link: the GET page only shows a button, so link scanners can't use it up. */
export async function confirmEmailLinkAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const tokenHash = text(formData, "token_hash");
  const rawType = text(formData, "type");
  const type: EmailLinkType | null = rawType === "recovery" ? "recovery" : rawType === "email" || rawType === "signup" ? "email" : null;
  if (!/^[A-Za-z0-9_-]{8,256}$/.test(tokenHash) || !type) {
    return { ok: false, message: "This link is incomplete. Open the newest email and use its button.", code: "VALIDATION" };
  }
  const gateway = await gatewayOrNull();
  if (!gateway) return unavailable();
  let userId: string;
  try {
    userId = await gateway.verifyEmailLink({ tokenHash, type });
  } catch (err) {
    const message = err instanceof AppError ? err.message : "Something went wrong. Please try again.";
    return { ok: false, message, code: err instanceof AppError ? err.code : "INTERNAL" };
  }
  // The link signed this browser in: the form continues with a full page load (see FormResult).
  if (type === "recovery") {
    await markRecovery(userId);
    return { ok: true, message: "Your link is confirmed.", continueTo: "/reset-password" };
  }
  await clearRecovery();
  return { ok: true, message: "Your email is confirmed and you're signed in.", continueTo: safeNextPath(text(formData, "next"), getSiteUrl()) };
}

export async function resetPasswordAction(_prev: FormResult | null, formData: FormData): Promise<FormResult> {
  const viewer = await getViewer();
  if (viewer.status === "visitor" || !(await hasRecoveryFor(viewer.userId))) {
    return { ok: false, message: "Your reset link has expired. Request a new one.", code: "UNAUTHENTICATED" };
  }
  const gateway = await gatewayOrNull();
  if (!gateway) return unavailable();
  const result = await changePassword(gateway, { password: text(formData, "password"), confirmPassword: text(formData, "confirmPassword") });
  if (result.ok) await clearRecovery();
  return result;
}

/** Sign out without navigating: the hydrated sign-out form then loads the sign-in page in full. */
export async function signOutNowAction(): Promise<void> {
  const gateway = await gatewayOrNull();
  if (gateway) {
    try {
      await gateway.signOut();
    } catch {
      // The cookies are cleared below either way; the access token simply expires.
    }
  }
  await clearAuthCookies();
  await clearRecovery();
}

/** The same, as a plain form POST before hydration (no JavaScript yet): ends with a redirect. */
export async function signOutAction(): Promise<void> {
  await signOutNowAction();
  redirect(SIGNED_OUT_PATH);
}

/** D07: retry profile bootstrap, then return to the page the student was on. */
export async function retryProfileAction(formData: FormData): Promise<void> {
  const returnTo = safeNextPath(text(formData, "returnTo"));
  const viewer = await getViewer();
  if (viewer.status === "visitor") redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  const gateway = await gatewayOrNull();
  if (gateway) {
    try {
      await gateway.ensureProfile();
    } catch {
      // Still failing: the page shows the recovery panel again.
    }
  }
  redirect(returnTo);
}
