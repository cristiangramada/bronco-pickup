import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_FILTERS, type DiscoveryFilters } from "@/domain/discovery-rules";

/**
 * Browser behaviour of the filter form: every change becomes a URL (router.push), never a client-side
 * filter. The server side (list_games) is tested in tests/db/discovery.test.ts and e2e/discovery.spec.ts.
 */

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const { DiscoveryFilterForm } = await import("./discovery-filters");

beforeEach(() => push.mockReset());

const renderForm = (filters: DiscoveryFilters = EMPTY_FILTERS) => render(<DiscoveryFilterForm filters={filters} today="2026-11-06" />);

describe("DiscoveryFilterForm", () => {
  it("applies the search on Enter, normalized, as a new history entry", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByRole("searchbox", { name: "Search games" }), "  sunset   doubles {Enter}");
    expect(push).toHaveBeenCalledWith("/games?q=sunset+doubles", { scroll: false });
  });

  it("applies each filter as soon as it changes, keeping the others", async () => {
    const user = userEvent.setup();
    renderForm({ ...EMPTY_FILTERS, q: "hoops" });
    await user.click(screen.getByRole("button", { name: /Filters/ }));
    await user.selectOptions(screen.getByLabelText("Sport"), "basketball");
    expect(push).toHaveBeenLastCalledWith("/games?q=hoops&sport=basketball", { scroll: false });
    await user.selectOptions(screen.getByLabelText("Campus location"), "bric");
    await user.selectOptions(screen.getByLabelText("Skill level"), "beginner");
    await user.selectOptions(screen.getByLabelText("Atmosphere"), "competitive");
    await user.selectOptions(screen.getByLabelText("Availability"), "open");
    expect(push).toHaveBeenLastCalledWith("/games?q=hoops&sport=basketball&location=bric&skill=beginner&atmosphere=competitive&availability=open", {
      scroll: false,
    });
    await user.selectOptions(screen.getByLabelText("Sport"), "");
    expect(push).toHaveBeenLastCalledWith("/games?q=hoops&location=bric&skill=beginner&atmosphere=competitive&availability=open", { scroll: false });
  });

  it("applies a complete date only, and clearing it removes the filter", async () => {
    const user = userEvent.setup();
    renderForm({ ...EMPTY_FILTERS, date: "2026-11-08" });
    const date = screen.getByLabelText("Date");
    expect(date).toHaveAttribute("min", "2026-11-06");
    expect(date).toBeVisible(); // panel opens when a panel filter is active
    await user.clear(date);
    expect(push).toHaveBeenLastCalledWith("/games", { scroll: false });
    push.mockReset();
    await user.type(date, "2026-11-09");
    expect(push).toHaveBeenLastCalledWith("/games?date=2026-11-09", { scroll: false });
  });

  it("toggles the panel with an expanded state and shows how many filters are active", async () => {
    const user = userEvent.setup();
    const { unmount } = renderForm();
    const toggle = screen.getByRole("button", { name: "Filters" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByLabelText("Sport")).not.toBeVisible();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Sport")).toBeVisible();
    unmount();

    renderForm({ ...EMPTY_FILTERS, sport: "tennis", availability: "open" });
    expect(screen.getByRole("button", { name: /^Filters\s*2\s*active$/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /Clear all/ })).toHaveAttribute("href", "/games");
  });

  it("marks the current quick sport chip and links each chip to its URL", () => {
    renderForm({ ...EMPTY_FILTERS, sport: "tennis", availability: "open" });
    const group = screen.getByRole("group", { name: "Quick sport filters" });
    expect(group).toBeVisible();
    expect(screen.getByRole("link", { name: "Tennis" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Soccer" })).toHaveAttribute("href", "/games?sport=soccer&availability=open");
    expect(screen.getByRole("link", { name: "All sports" })).toHaveAttribute("href", "/games?availability=open");
  });

  it("shows what the URL says after Back/Forward changes it", () => {
    const { rerender } = renderForm({ ...EMPTY_FILTERS, q: "tennis" });
    expect(screen.getByRole("searchbox")).toHaveValue("tennis");
    rerender(<DiscoveryFilterForm filters={{ ...EMPTY_FILTERS, q: "soccer", skill: "advanced" }} today="2026-11-06" />);
    expect(screen.getByRole("searchbox")).toHaveValue("soccer");
    expect(screen.getByLabelText("Skill level")).toHaveValue("advanced");
  });

  it("is a plain GET form to /games for browsers without JavaScript", () => {
    renderForm();
    const form = screen.getByRole("search", { name: "Search and filter games" });
    expect(form).toHaveAttribute("action", "/games");
    expect(form).toHaveAttribute("method", "get");
  });
});
