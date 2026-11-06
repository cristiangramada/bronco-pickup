"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";
import { PRIMARY_NAV, activeNavHref } from "./nav-config";

/*
 * With Cache Components, usePathname() on dynamic routes must sit behind <Suspense>. The fallback
 * renders the same links without the current-page highlight, so navigation is never missing.
 */

function SidebarList({ active }: { active: string | null }) {
  return (
    <ul className="grid gap-[5px]">
      {PRIMARY_NAV.map((item) => {
        const current = item.href === active;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-[46px] items-center gap-3 rounded-[13px] px-[13px] py-2.5 font-bold transition",
                current ? "bg-white/15 text-white shadow-[inset_3px_0_0_var(--color-gold)]" : "text-white/80 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveSidebarList() {
  return <SidebarList active={activeNavHref(usePathname())} />;
}

/** Desktop sidebar navigation list. */
export function SidebarNav() {
  return (
    <Suspense fallback={<SidebarList active={null} />}>
      <ActiveSidebarList />
    </Suspense>
  );
}

function MobileList({ active }: { active: string | null }) {
  return (
    <ul className="grid grid-cols-4">
      {PRIMARY_NAV.map((item) => {
        const current = item.href === active;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "grid min-h-[53px] justify-items-center gap-0.5 rounded-[13px] p-1.5 text-center text-xs font-bold",
                current ? "bg-mint text-brand" : "text-muted hover:text-ink",
              )}
            >
              <Icon name={item.icon} />
              <span>{item.shortLabel}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveMobileList() {
  return <MobileList active={activeNavHref(usePathname())} />;
}

/** Mobile bottom navigation bar (shown below the md breakpoint). */
export function MobileNav() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-3 bottom-2.5 z-40 rounded-[19px] border border-line bg-white/95 p-[7px] shadow-lift backdrop-blur md:hidden"
    >
      <Suspense fallback={<MobileList active={null} />}>
        <ActiveMobileList />
      </Suspense>
    </nav>
  );
}
