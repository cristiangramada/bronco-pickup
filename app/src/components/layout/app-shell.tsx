import { Suspense, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { HeaderAccount, SidebarAccount, ViewerAuthSync } from "./account-area";
import { BrandLink } from "./brand";
import { MobileNav, SidebarNav } from "./primary-nav";

/**
 * Signed-in style application shell from BroncoPickup-UI.html: fixed sidebar on desktop, sticky top
 * bar, and bottom navigation on mobile.
 *
 * Account area (Stage 3): the static shell prerenders; the session-aware parts stream in behind
 * <Suspense> with a neutral placeholder, so no identity is ever shown before the server has checked
 * the session.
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
          <Suspense fallback={<AccountPlaceholder />}>
            <SidebarAccount />
          </Suspense>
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
            <div className="md:hidden">
              <Suspense fallback={<span className="inline-block min-h-11 w-[84px]" aria-hidden />}>
                <HeaderAccount />
              </Suspense>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="px-[17px] pt-6 pb-28 focus:outline-none md:px-[clamp(24px,4vw,52px)] md:pt-[clamp(24px,4vw,52px)]">
          <div className="mx-auto max-w-[1280px]">{children}</div>
        </main>
      </div>

      <MobileNav />
      <Suspense fallback={null}>
        <ViewerAuthSync />
      </Suspense>
    </div>
  );
}

function AccountPlaceholder() {
  return (
    <div className="flex items-center gap-2.5" aria-hidden>
      <span className="size-[42px] shrink-0 animate-pulse rounded-full bg-white/15" />
      <span className="h-4 w-28 animate-pulse rounded bg-white/15" />
    </div>
  );
}
