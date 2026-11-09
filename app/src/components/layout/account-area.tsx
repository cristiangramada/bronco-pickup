import { Avatar } from "@/components/ui/avatar";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SignOutForm } from "@/features/auth/sign-out-form";
import { getViewer } from "@/server/session";
import type { Viewer } from "@/application/auth";
import { AuthSync } from "./auth-sync";
import { SignInLink } from "./sign-in-link";

/*
 * Session-aware parts of the app shell. They read the session cookie, so each sits behind its own
 * <Suspense> boundary in AppShell and streams in after the static shell (Cache Components).
 * They show only the student's own display name and avatar; the email is never put in the shell.
 */

function accountKey(viewer: Viewer): string {
  return viewer.status === "visitor" ? "visitor" : viewer.userId;
}

const onDark =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full border border-white/30 bg-transparent px-3.5 py-1.5 text-sm font-bold text-white transition hover:bg-white/10";

/** Works before hydration (plain form POST) and, once hydrated, ends with a full page load. */
function SignOutButton({ tone }: { tone: "light" | "dark" }) {
  return <SignOutForm className={tone === "dark" ? onDark : buttonClasses("secondary", "sm", "whitespace-nowrap")} />;
}

/** Cross-tab account sync for any layout (see AuthSync). Renders nothing visible. */
export async function ViewerAuthSync() {
  return <AuthSync accountKey={accountKey(await getViewer())} />;
}

/** Desktop sidebar footer. */
export async function SidebarAccount() {
  const viewer = await getViewer();
  return (
    <>
      {viewer.status === "visitor" ? (
        <div className="flex items-center gap-2.5">
          <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-white/15" aria-hidden>
            <Icon name="user" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold">Not signed in</p>
            <SignInLink className="text-sm text-[#ffd66c] underline-offset-2 hover:underline">Sign in or register</SignInLink>
          </div>
        </div>
      ) : (
        // grid-cols-1 is minmax(0, 1fr): without it the grid's auto column grows to the name's
        // unwrapped width and a long display name runs past the sidebar instead of truncating.
        <div className="grid grid-cols-1 gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {viewer.status === "student" ? (
              <Avatar name={viewer.profile.displayName} path={viewer.profile.avatarPath} decorative />
            ) : (
              <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-gold font-extrabold text-gold-ink" aria-hidden>
                <Icon name="user" />
              </span>
            )}
            <div className="min-w-0">
              {/* The full name stays in the accessible text; title shows it on hover when it's cut. */}
              <p className="truncate text-sm font-bold" title={viewer.status === "student" ? viewer.profile.displayName : undefined}>
                {viewer.status === "student" ? viewer.profile.displayName : "Profile setup incomplete"}
              </p>
              <p className="text-xs text-white/75">
                {viewer.status === "student" && viewer.profile.role === "administrator" ? "Signed in · Administrator" : "Signed in"}
              </p>
            </div>
          </div>
          <SignOutButton tone="dark" />
        </div>
      )}
    </>
  );
}

/** Mobile top bar: sign-in button for visitors, sign-out for students. */
export async function HeaderAccount() {
  const viewer = await getViewer();
  if (viewer.status === "visitor") {
    return (
      <SignInLink className={buttonClasses("secondary", "sm", "whitespace-nowrap")}>
        Sign in
      </SignInLink>
    );
  }
  return <SignOutButton tone="light" />;
}
