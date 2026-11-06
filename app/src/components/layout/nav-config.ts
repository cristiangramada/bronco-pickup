import type { IconName } from "@/components/ui/icon";

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: IconName;
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/games", label: "Discover", shortLabel: "Discover", icon: "home" },
  { href: "/my-games", label: "My Games", shortLabel: "My Games", icon: "calendar" },
  { href: "/games/new", label: "Create a Game", shortLabel: "Create", icon: "plus" },
  { href: "/profile", label: "Profile", shortLabel: "Profile", icon: "user" },
];

/** Which primary nav item is current for a pathname. */
export function activeNavHref(pathname: string): string | null {
  if (pathname === "/games/new") return "/games/new";
  if (pathname === "/games" || pathname.startsWith("/games/")) return "/games";
  if (pathname.startsWith("/my-games")) return "/my-games";
  if (pathname.startsWith("/profile")) return "/profile";
  return null;
}
