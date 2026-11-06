import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { BrandLink } from "./brand";
import { MobileNav, SidebarNav } from "./primary-nav";

/**
 * Signed-in style application shell from BroncoPickup-UI.html: fixed sidebar on desktop, sticky top
 * bar, and bottom navigation on mobile.
 *
 * Account area: real authentication arrives in Stage 3. Until then the shell honestly shows the
 * visitor state; it never displays a sample identity.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[252px] flex-col bg-sidebar px-[18px] py-[26px] text-white md:flex">
        <BrandLink className="px-2 pb-6 text-white" />
        <nav aria-label="Primary">
          <p className="mx-3 mt-5 mb-2.5 text-xs font-extrabold tracking-[.15em] text-white/70 uppercase" aria-hidden>
            Explore
          </p>
          <SidebarNav />
        </nav>
        <div className="mt-auto border-t border-white/15 px-2 pt-[18px]">
          <AccountSummary />
        </div>
      </aside>

      <div className="min-h-screen md:ml-[252px]">
        <header className="sticky top-0 z-30 flex min-h-[66px] items-center justify-between gap-5 border-b border-line/80 bg-canvas/90 px-[17px] py-2.5 backdrop-blur-lg md:min-h-[76px] md:px-[clamp(20px,4vw,58px)]">
          <BrandLink small className="text-lg md:hidden" />
          <p className="hidden text-sm text-muted md:block">Pickup games around Cal Poly Pomona</p>
          <div className="flex items-center gap-2">
            <ButtonLink href="/games/new" variant="gold" size="sm">
              <Icon name="plus" />
              <span className="max-[450px]:sr-only">Create game</span>
            </ButtonLink>
            <ButtonLink href="/sign-in" variant="secondary" size="sm" className="md:hidden">
              Sign in
            </ButtonLink>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="px-[17px] pt-6 pb-28 focus:outline-none md:px-[clamp(24px,4vw,52px)] md:pt-[clamp(24px,4vw,52px)]">
          <div className="mx-auto max-w-[1280px]">{children}</div>
        </main>
      </div>

      <MobileNav />
    </div>
  );
}

function AccountSummary() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-white/15" aria-hidden>
        <Icon name="user" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold">Not signed in</p>
        <Link href="/sign-in" className="text-sm text-[#ffd66c] underline-offset-2 hover:underline">
          Sign in or register
        </Link>
      </div>
    </div>
  );
}
