import { AppError, ERROR_STATUS, type ErrorCode, type FieldErrors } from "@/application/errors";

/**
 * Translate PostgREST / PostgreSQL errors into the application error contract.
 * Database functions raise SQLSTATE P0001 with message = contract code, detail = user-facing text
 * and hint = JSON field errors (see app_private.raise_app_error in the core_tables migration).
 * Anything else becomes a generic message: no SQL, constraint names or values leak to callers.
 */
export interface DatabaseErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION: "Some details need attention.",
  UNAUTHENTICATED: "Sign in to continue.",
  FORBIDDEN: "You don't have permission to do that.",
  NOT_FOUND: "This item is not available.",
  FULL: "This game is full.",
  STARTED: "This game has already started.",
  VERSION_CONFLICT: "This item changed since you opened it. Reload to see the latest version.",
  IDEMPOTENCY_CONFLICT: "This request was already used with different details.",
  RATE_LIMITED: "Too many requests. Wait a moment and try again.",
  UNAVAILABLE: "The service is unavailable right now. Try again shortly.",
  INTERNAL: "Something went wrong. Please try again.",
};

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(ERROR_STATUS, value);
}

export function parseFieldErrors(hint: string | null | undefined): FieldErrors | undefined {
  if (!hint) return undefined;
  try {
    const parsed: unknown = JSON.parse(hint);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    const out: FieldErrors = {};
    for (const [field, messages] of Object.entries(parsed)) {
      if (Array.isArray(messages) && messages.every((m) => typeof m === "string")) out[field] = messages;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

export function toAppError(error: DatabaseErrorLike | null | undefined, httpStatus?: number): AppError {
  const code = error?.code ?? "";
  const message = error?.message ?? "";

  if (code === "P0001" && isErrorCode(message)) {
    const fieldErrors = message === "VALIDATION" ? parseFieldErrors(error?.hint) : undefined;
    return new AppError(message, error?.details || DEFAULT_MESSAGES[message], fieldErrors);
  }
  // Missing privilege: anonymous callers are asked to sign in, signed-in callers are denied.
  if (code === "42501") {
    return httpStatus === 401
      ? new AppError("UNAUTHENTICATED", DEFAULT_MESSAGES.UNAUTHENTICATED)
      : new AppError("FORBIDDEN", DEFAULT_MESSAGES.FORBIDDEN);
  }
  // PostgREST JWT problems (expired / invalid token).
  if (code === "PGRST301" || code === "PGRST302" || code === "PGRST303") {
    return new AppError("UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }
  // Integrity violations that slipped past function validation.
  if (code.startsWith("23") || code === "22P02" || code === "22001") {
    return new AppError("VALIDATION", DEFAULT_MESSAGES.VALIDATION);
  }
  if (httpStatus === 429) return new AppError("RATE_LIMITED", DEFAULT_MESSAGES.RATE_LIMITED);
  // Network failure / service down (supabase-js reports status 0 or no code).
  const unavailableStatus = httpStatus === 0 || httpStatus === 502 || httpStatus === 503 || httpStatus === 504;
  if (unavailableStatus || (!code && /fetch|network|ECONNREFUSED/i.test(message))) {
    return new AppError("UNAVAILABLE", DEFAULT_MESSAGES.UNAVAILABLE);
  }
  return new AppError("INTERNAL", DEFAULT_MESSAGES.INTERNAL);
}
