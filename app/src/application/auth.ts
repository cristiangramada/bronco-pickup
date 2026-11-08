import { AppError, type FieldErrors } from "./errors";
import { displayNameProblem, emailProblem, isCppEmail, normalizeEmail, passwordProblem } from "@/domain/auth-rules";

/**
 * Authentication use cases (FR-01, D01/D07, A01/A09). They depend only on the AuthGateway port, so
 * the Supabase adapter (src/data/auth-gateway.ts) can be replaced by a fake in unit tests.
 * Passwords are passed straight to the gateway and never logged, returned or echoed into form state.
 */

export interface AuthUser {
  id: string;
  email: string;
  emailConfirmed: boolean;
}

export interface OwnProfileSummary {
  displayName: string;
  avatarPath: string | null;
  role: "student" | "administrator";
}

export type EmailLinkType = "email" | "recovery";

export interface AuthGateway {
  /** Validated with the Auth server (detects revoked sessions); null when signed out or invalid. */
  getUser(): Promise<AuthUser | null>;
  /** Throws AppError (VALIDATION with field errors, RATE_LIMITED, UNAVAILABLE…). */
  signUp(input: { email: string; password: string; displayName: string; emailRedirectTo: string }): Promise<void>;
  signIn(input: { email: string; password: string }): Promise<void>;
  signOut(): Promise<void>;
  resendConfirmation(input: { email: string; emailRedirectTo: string }): Promise<void>;
  requestPasswordReset(input: { email: string; redirectTo: string }): Promise<void>;
  /** Uses a one-time email token hash; on success the session cookie is set. Returns the user id. */
  verifyEmailLink(input: { tokenHash: string; type: EmailLinkType }): Promise<string>;
  /** PKCE fallback for /auth/callback. */
  exchangeCode(code: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  /** Own profile through RLS; null when no row exists. */
  getOwnProfile(userId: string): Promise<OwnProfileSummary | null>;
  /** D07 server-side bootstrap retry (ensure_profile RPC). */
  ensureProfile(): Promise<OwnProfileSummary>;
}

// ---------------------------------------------------------------------------------------------
// Viewer (who is making this request)
// ---------------------------------------------------------------------------------------------

export type Viewer =
  | { status: "visitor" }
  | { status: "student"; userId: string; email: string; profile: OwnProfileSummary }
  /** Signed in, but the profile could not be created even after a retry (D07: block dependent writes). */
  | { status: "profile_missing"; userId: string; email: string };

/**
 * Resolve the caller. A03/A01: a session that is unconfirmed or not exactly @cpp.edu is treated as a
 * visitor. Never trusts ids or roles from forms, local state or user metadata: identity comes from
 * the Auth server and the role from the RLS-protected profile row.
 */
export async function resolveViewer(gateway: AuthGateway): Promise<Viewer> {
  const user = await gateway.getUser();
  if (!user || !user.emailConfirmed || !isCppEmail(user.email)) return { status: "visitor" };

  let profile: OwnProfileSummary | null = null;
  try {
    profile = await gateway.getOwnProfile(user.id);
  } catch {
    profile = null;
  }
  if (!profile) {
    try {
      profile = await gateway.ensureProfile();
    } catch {
      return { status: "profile_missing", userId: user.id, email: user.email };
    }
  }
  return { status: "student", userId: user.id, email: user.email, profile };
}

// ---------------------------------------------------------------------------------------------
// Form use cases
// ---------------------------------------------------------------------------------------------

/**
 * Result returned to form components. `values` never contains a password. `continueTo` (a local
 * path, already checked with safeNextPath) is set when the account changed: the form then loads it
 * as a full page, so nothing the previous account rendered stays in the tab.
 */
export type FormResult<Values extends Record<string, string> = Record<string, string>> =
  | { ok: true; message?: string; values?: Partial<Values>; continueTo?: string }
  | { ok: false; message: string; fieldErrors?: FieldErrors; values?: Partial<Values>; code?: string };

function field(fieldErrors: FieldErrors, name: string, problem: string | null) {
  if (problem) fieldErrors[name] = [problem];
}

function failure<V extends Record<string, string>>(err: unknown, values: Partial<V>): FormResult<V> {
  if (err instanceof AppError) {
    return { ok: false, message: err.message, fieldErrors: err.fieldErrors, values, code: err.code };
  }
  return { ok: false, message: "Something went wrong. Please try again.", values, code: "INTERNAL" };
}

const CHECK_INBOX =
  "Check your @cpp.edu inbox for a confirmation link. If you registered before, sign in instead or use \"Forgot password\".";

export interface RegisterInput {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

/**
 * Registration. A duplicate address gets the same "check your inbox" answer as a new one, so the
 * form cannot be used to discover who has an account.
 */
export async function register(
  gateway: AuthGateway,
  input: RegisterInput,
  emailRedirectTo: string,
): Promise<FormResult<{ displayName: string; email: string }>> {
  const email = normalizeEmail(input.email);
  const displayName = input.displayName.trim();
  const values = { displayName, email };
  const fieldErrors: FieldErrors = {};
  field(fieldErrors, "displayName", displayNameProblem(displayName));
  field(fieldErrors, "email", emailProblem(email));
  field(fieldErrors, "password", passwordProblem(input.password));
  if (!fieldErrors.password && input.password !== input.confirmPassword) {
    fieldErrors.confirmPassword = ["The passwords do not match."];
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Some details need attention.", fieldErrors, values, code: "VALIDATION" };
  }
  try {
    // The gateway treats "already registered" as success for the same reason.
    await gateway.signUp({ email, password: input.password, displayName, emailRedirectTo });
  } catch (err) {
    return failure(err, values);
  }
  return { ok: true, message: CHECK_INBOX, values: { email } };
}

export async function signIn(gateway: AuthGateway, input: { email: string; password: string }): Promise<FormResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  const values = { email };
  const fieldErrors: FieldErrors = {};
  if (email === "") fieldErrors.email = ["Enter your email address."];
  if (input.password === "") fieldErrors.password = ["Enter your password."];
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "Some details need attention.", fieldErrors, values, code: "VALIDATION" };
  }
  // Not an eligible address: no account can exist, so answer like a wrong password.
  if (!isCppEmail(email)) return { ok: false, message: "Email or password is incorrect.", values, code: "UNAUTHENTICATED" };
  try {
    await gateway.signIn({ email, password: input.password });
    return { ok: true };
  } catch (err) {
    return failure(err, values);
  }
}

export async function resendConfirmation(gateway: AuthGateway, rawEmail: string, emailRedirectTo: string): Promise<FormResult<{ email: string }>> {
  const email = normalizeEmail(rawEmail);
  const problem = emailProblem(email);
  if (problem) return { ok: false, message: problem, fieldErrors: { email: [problem] }, values: { email }, code: "VALIDATION" };
  try {
    await gateway.resendConfirmation({ email, emailRedirectTo });
  } catch (err) {
    if (!(err instanceof AppError) || err.code === "RATE_LIMITED" || err.code === "UNAVAILABLE") return failure(err, { email });
  }
  return { ok: true, message: "If that account is waiting for confirmation, a new link is on its way." };
}

/** Always answers the same way whether or not the account exists (no account discovery). */
export async function requestPasswordReset(gateway: AuthGateway, rawEmail: string, redirectTo: string): Promise<FormResult<{ email: string }>> {
  const email = normalizeEmail(rawEmail);
  const problem = emailProblem(email);
  if (problem) return { ok: false, message: problem, fieldErrors: { email: [problem] }, values: { email }, code: "VALIDATION" };
  try {
    await gateway.requestPasswordReset({ email, redirectTo });
  } catch (err) {
    if (err instanceof AppError && (err.code === "RATE_LIMITED" || err.code === "UNAVAILABLE")) return failure(err, { email });
  }
  return { ok: true, message: "If an account uses that address, we sent a link to choose a new password. It expires in one hour." };
}

export async function changePassword(gateway: AuthGateway, input: { password: string; confirmPassword: string }): Promise<FormResult> {
  const fieldErrors: FieldErrors = {};
  field(fieldErrors, "password", passwordProblem(input.password));
  if (!fieldErrors.password && input.password !== input.confirmPassword) fieldErrors.confirmPassword = ["The passwords do not match."];
  if (Object.keys(fieldErrors).length > 0) return { ok: false, message: "Some details need attention.", fieldErrors, code: "VALIDATION" };
  try {
    await gateway.updatePassword(input.password);
    return { ok: true, message: "Your password was changed." };
  } catch (err) {
    return failure(err, {});
  }
}
