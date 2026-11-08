import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MyGameCard } from "@/application/dto";
import type { MyGamesResult } from "@/application/my-games";
import { MyGamesResults } from "./my-games-results";

/**
 * Presentation only: what each committed result looks like. Real schedules come from
 * tests/db/my-games.test.ts and e2e/my-games.spec.ts.
 */

vi.mock("next/navigation", () => ({ usePathname: () => "/my-games" }));

const game = (over: Partial<MyGameCard>): MyGameCard => ({
  id: "22222222-2222-4222-8222-222222222222",
  title: "Sunset Doubles",
  sport: "tennis",
  // 18:00 UTC = 10:00 campus time (PST) on Jan 5.
  startsAt: "2030-01-05T18:00:00.000Z",
  location: "tennis_courts",
  skillLevel: "intermediate",
  atmosphere: "casual",
  participantCount: 2,
  maxPlayers: 4,
  spotsLeft: 2,
  status: "open",
  organizerName: "Maya",
  isOrganizer: false,
  ...over,
});

function ok(items: MyGameCard[], over: Partial<Extract<MyGamesResult, { ok: true }>["page"]> = {}, cursorReset = false): MyGamesResult {
  return {
    ok: true,
    cursorReset,
    page: { view: "upcoming", items, total: items.length, counts: { upcoming: items.length, hosting: items.filter((g) => g.isOrganizer).length }, nextCursor: null, prevCursor: null, isFirstPage: true, ...over },
  };
}

describe("MyGamesResults", () => {
  it("lists hosted and joined games with truthful role, organizer, time and capacity", () => {
    const hosted = game({ id: "33333333-3333-4333-8333-333333333333", title: "My Hoops", sport: "basketball", isOrganizer: true, organizerName: "Me", participantCount: 6, spotsLeft: 0, maxPlayers: 6, status: "full" });
    render(<MyGamesResults result={ok([hosted, game({})])} view="upcoming" />);

    const nav = screen.getByRole("navigation", { name: "My Games views" });
    expect(within(nav).getByRole("link", { name: "Upcoming 2 games" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Hosting 1 game" })).toHaveAttribute("href", "/my-games?view=hosting");
    expect(screen.getByText("2 upcoming games")).toBeInTheDocument();

    const rows = within(screen.getByRole("list", { name: "Your upcoming games" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Hosting")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Full")).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("6 of 6 players · no spots left · Hosted by you");
    expect(within(rows[0]).getByRole("link", { name: /Open game.*My Hoops/ })).toHaveAttribute("href", "/games/33333333-3333-4333-8333-333333333333");

    expect(within(rows[1]).getByText("Joined")).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("2 of 4 players · 2 spots left · Hosted by Maya");
    expect(rows[1]).toHaveTextContent("10:00 AM");
    expect(within(rows[1]).getByText(/10:00 AM/).closest("time")).toHaveAttribute("dateTime", "2030-01-05T18:00:00.000Z");
  });

  it("singular spot and a missing organizer name are worded honestly", () => {
    render(<MyGamesResults result={ok([game({ spotsLeft: 1, participantCount: 3, organizerName: null })])} view="upcoming" />);
    expect(within(screen.getByRole("list", { name: "Your upcoming games" })).getByRole("listitem")).toHaveTextContent("3 of 4 players · 1 spot left · Organizer not shown");
    expect(screen.getByText("1 upcoming game")).toBeInTheDocument();
  });

  it("empty Upcoming and empty Hosting point to the next step", () => {
    const { unmount } = render(<MyGamesResults result={ok([])} view="upcoming" />);
    expect(screen.getByRole("heading", { name: "Your schedule is wide open" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Discover games" })).toHaveAttribute("href", "/games");
    unmount();
    render(<MyGamesResults result={ok([], { view: "hosting" })} view="hosting" />);
    expect(screen.getByText("You're not hosting any upcoming games")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create a game/ })).toHaveAttribute("href", "/games/new");
    expect(within(screen.getByRole("navigation", { name: "My Games views" })).getByRole("link", { name: /Hosting/ })).toHaveAttribute("aria-current", "page");
  });

  it("a page past the end, a reset cursor and an unknown view explain themselves", () => {
    render(<MyGamesResults result={ok([], { isFirstPage: false }, true)} view="upcoming" invalidView />);
    expect(screen.getByRole("heading", { name: "No more games on this page" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute("href", "/my-games");
    expect(screen.getByText("Showing the first page")).toBeInTheDocument();
    expect(screen.getByText("Showing Upcoming")).toBeInTheDocument();
  });

  it("paging links keep the view", () => {
    render(<MyGamesResults result={ok([game({ isOrganizer: true })], { view: "hosting", nextCursor: "n1", prevCursor: "p1", isFirstPage: false })} view="hosting" />);
    const pages = screen.getByRole("navigation", { name: "My Games pages" });
    expect(within(pages).getByRole("link", { name: /Earlier games/ })).toHaveAttribute("href", "/my-games?view=hosting&cursor=p1");
    expect(within(pages).getByRole("link", { name: /Later games/ })).toHaveAttribute("href", "/my-games?view=hosting&cursor=n1");
    expect(screen.getByText("Hosting 1 upcoming game")).toBeInTheDocument();
  });

  it("signed out: says so and links to sign-in back here; no rows", () => {
    render(<MyGamesResults result={{ ok: false, kind: "signed_out", code: "UNAUTHENTICATED", message: "Your session has ended." }} view="upcoming" />);
    expect(screen.getByRole("status")).toHaveTextContent("You're signed out");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fmy-games");
    expect(screen.queryByRole("list", { name: "Your upcoming games" })).toBeNull();
  });

  it("refused and failed loads are errors; only a failure offers a retry", () => {
    const { unmount } = render(<MyGamesResults result={{ ok: false, kind: "forbidden", code: "FORBIDDEN", message: "Confirm your email." }} view="upcoming" />);
    expect(screen.getByRole("alert")).toHaveTextContent("My Games isn't available for this account");
    expect(screen.queryByRole("link", { name: "Try again" })).toBeNull();
    unmount();
    render(<MyGamesResults result={{ ok: false, kind: "error", code: "UNAVAILABLE", message: "We couldn't load your games." }} view="hosting" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your games couldn't be loaded");
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/my-games?view=hosting");
  });
});
