import { z } from "zod";
import { AppError } from "@/application/errors";
import type { AuthGateway, OwnProfileSummary } from "@/application/auth";
import type { DataClient } from "./client";
import { toAppError } from "./errors";

/**
 * Supabase Auth adapter for the AuthGateway port. Works with any DataClient: the cookie-based
 * server client in the app, or a plain client in integration tests. Provider error codes are
 * translated into the application contract; provider messages, tokens and passwords never reach
 * callers or logs.
 */

interface AuthErrorLike {
  code?: string;
  status?: number;
  message?: string;
  name?: string;
}

/** Translate a Supabase Auth error. Exported for unit tests. */
export function toAuthAppError(error: AuthErrorLike): AppError {
  const code = error.code ?? "";
  const status = error.status ?? 0;
  switch (code) {
    case "invalid_credentials":
      return new AppError("UNAUTHENTICATED", "Email or password is incorrect.");
    case "email_not_confirmed":
      return new AppError("FORBIDDEN", "Confirm your email address first. Check your @cpp.edu inbox for the link, or send a new one below.");
    case "weak_password":
      return new AppError("VALIDATION", "Choose a different password.", { password: ["Use 8–72 characters."] });
    case "same_password":
      return new AppError("VALIDATION", "Choose a password you have not used for this account.", {
        password: ["The new password must be different from the current one."],
      });
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
    case "bad_code_verifier":
      return new AppError("VALIDATION", "This link has expired or was already used. Request a new one.");
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return new AppError("RATE_LIMITED", "Too many attempts. Wait a minute and try again.");
    case "signup_disabled":
    case "email_provider_disabled":
      return new AppError("UNAVAILABLE", "Registration is closed right now.");
    case "session_not_found":
    case "session_expired":
    case "refresh_token_not_found":
    case "refresh_token_already_used":
    case "user_not_found":
    case "bad_jwt":
    case "no_authorization":
      return new AppError("UNAUTHENTICATED", "Your session has expired. Sign in again.");
    case "email_address_invalid":
      return new AppError("VALIDATION", "Enter a valid email address.", { email: ["Enter a valid email address, like bronco@cpp.edu."] });
    case "user_banned":
      return new AppError("FORBIDDEN", "This account can't sign in right now.");
  }
  // The before-user-created hook answers 403 for an ineligible domain (backstop for the form check).
  if (status === 403) {
    return new AppError("VALIDATION", "Use your @cpp.edu email address to register.", { email: ["Use your @cpp.edu email address to register."] });
  }
  if (status === 429) return new AppError("RATE_LIMITED", "Too many attempts. Wait a minute and try again.");
  if (status === 0 || status >= 500 || error.name === "AuthRetryableFetchError") {
    return new AppError("UNAVAILABLE", "Accounts are unavailable right now. Try again shortly.");
  }
  return new AppError("INTERNAL", "Something went wrong. Please try again.");
}

const profileRow = z.object({
  display_name: z.string(),
  avatar_path: z.string().nullable(),
  role: z.enum(["student", "administrator"]),
});

function toProfile(row: unknown): OwnProfileSummary {
  const parsed = profileRow.parse(row);
  return { displayName: parsed.display_name, avatarPath: parsed.avatar_path, role: parsed.role };
}

export function createAuthGateway(db: DataClient): AuthGateway {
  return {
    async getUser() {
      const { data, error } = await db.auth.getUser();
      if (error || !data.user) return null;
      const { id, email, email_confirmed_at } = data.user;
      return { id, email: email ?? "", emailConfirmed: Boolean(email_confirmed_at) };
    },

    async signUp({ email, password, displayName, emailRedirectTo }) {
      const { error } = await db.auth.signUp({
        email,
        password,
        // Only display_name is read by the profile bootstrap; role is never taken from metadata.
        options: { emailRedirectTo, data: { display_name: displayName } },
      });
      // Duplicate addresses look like a new registration to the caller (no account discovery).
      if (error && error.code !== "user_already_exists") throw toAuthAppError(error);
    },

    async signIn({ email, password }) {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw toAuthAppError(error);
    },

    async signOut() {
      // "local" ends this browser's session (its refresh token is revoked) and clears the cookies.
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error && error.code !== "session_not_found" && error.status !== 401 && error.status !== 403) throw toAuthAppError(error);
    },

    async resendConfirmation({ email, emailRedirectTo }) {
      const { error } = await db.auth.resend({ type: "signup", email, options: { emailRedirectTo } });
      if (error) throw toAuthAppError(error);
    },

    async requestPasswordReset({ email, redirectTo }) {
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw toAuthAppError(error);
    },

    async verifyEmailLink({ tokenHash, type }) {
      const { data, error } = await db.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error || !data.user) throw toAuthAppError(error ?? { code: "otp_expired" });
      return data.user.id;
    },

    async exchangeCode(code) {
      const { error } = await db.auth.exchangeCodeForSession(code);
      if (error) throw toAuthAppError(error);
    },

    async updatePassword(password) {
      const { error } = await db.auth.updateUser({ password });
      if (error) throw toAuthAppError(error);
    },

    async getOwnProfile(userId) {
      const { data, error, status } = await db.from("profiles").select("display_name, avatar_path, role").eq("id", userId).maybeSingle();
      if (error) throw toAppError(error, status);
      return data ? toProfile(data) : null;
    },

    async ensureProfile() {
      const { data, error, status } = await db.rpc("ensure_profile");
      if (error) throw toAppError(error, status);
      return toProfile(data);
    },
  };
}
