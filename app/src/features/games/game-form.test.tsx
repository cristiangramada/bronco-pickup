import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameFormValues } from "@/domain/game-rules";

/**
 * Client behaviour of the create/edit form. The Server Actions are replaced by spies here; the real
 * actions run in the Playwright tests (e2e/games.spec.ts) against the local database.
 */

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const createGameAction = vi.fn();
const updateGameAction = vi.fn();
vi.mock("./actions", () => ({
  createGameAction: (...args: unknown[]) => createGameAction(...args),
  updateGameAction: (...args: unknown[]) => updateGameAction(...args),
}));

const { GameForm } = await import("./game-form");

const blank: GameFormValues = {
  title: "",
  sport: "",
  description: "",
  localDate: "2099-06-01",
  localTime: "16:00",
  utcOffset: "",
  location: "",
  skillLevel: "intermediate",
  atmosphere: "casual",
  maxPlayers: "8",
};

const filled: GameFormValues = { ...blank, title: "Hoops", sport: "basketball", description: "Bring water.", location: "bric" };

beforeEach(() => {
  push.mockReset();
  createGameAction.mockReset();
  updateGameAction.mockReset();
});

describe("GameForm (create)", () => {
  it("shows every problem in the browser without calling the server", async () => {
    const user = userEvent.setup();
    render(<GameForm mode="create" initial={{ ...blank, maxPlayers: "" }} today="2026-11-06" requestId="req-1" />);
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Some game details need attention.");
    expect(screen.getByText("Enter a title.")).toBeVisible();
    expect(screen.getByText("Choose a sport from the list.")).toBeVisible();
    expect(screen.getByText("Enter a description.")).toBeVisible();
    expect(screen.getByText("Choose a location from the list.")).toBeVisible();
    expect(screen.getByText("Enter a whole number from 2 to 30.")).toBeVisible();
    expect(screen.getByLabelText(/^Game title/)).toHaveAttribute("aria-invalid", "true");
    expect(createGameAction).not.toHaveBeenCalled();
  });

  it("hides a field's error once it's edited, and checks again on the next submit", async () => {
    const user = userEvent.setup();
    render(<GameForm mode="create" initial={{ ...filled, title: "" }} today="2026-11-06" requestId="req-1" />);
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect(await screen.findByText("Enter a title.")).toBeVisible();
    await user.type(screen.getByLabelText(/^Game title/), " ");
    expect(screen.queryByText("Enter a title.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect(await screen.findByText("Enter a title.")).toBeVisible();
  });

  it("lists only the locations that offer the chosen sport and clears an incompatible one (A07)", async () => {
    const user = userEvent.setup();
    render(<GameForm mode="create" initial={filled} today="2026-11-06" requestId="req-1" />);
    const location = screen.getByLabelText(/^CPP location/);
    expect(location).toHaveValue("bric");
    await user.selectOptions(screen.getByLabelText(/^Sport/), "tennis");
    expect(location).toHaveValue("");
    expect(within(location).getAllByRole("option").map((o) => o.textContent)).toEqual(["Choose a location", "Tennis Courts"]);
    expect(screen.getByText(/BRIC doesn't offer Tennis, so the location was cleared/)).toBeInTheDocument();
  });

  it("asks which time is meant on the fall-back date, and flags a spring-forward gap (D04)", async () => {
    const user = userEvent.setup();
    render(<GameForm mode="create" initial={{ ...filled, localDate: "2099-11-01", localTime: "01:30" }} today="2026-11-06" requestId="req-1" />);
    const group = screen.getByRole("group", { name: /Which 1:30/ });
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect(await screen.findByText(/Choose which one you mean/)).toBeVisible();
    await user.click(within(group).getByRole("radio", { name: /1:30\sAM PST/ }));
    createGameAction.mockResolvedValue({ ok: true, gameId: "g1", message: "Game published." });
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    const sent = createGameAction.mock.calls[0][1] as FormData;
    expect(sent.get("utcOffset")).toBe("-08:00");
    expect(sent.get("localTime")).toBe("01:30");
  });

  it("sends the request id with the form and opens the saved game afterwards", async () => {
    const user = userEvent.setup();
    createGameAction.mockResolvedValue({ ok: true, gameId: "g1", message: "Game published." });
    render(<GameForm mode="create" initial={filled} today="2026-11-06" requestId="req-1" />);
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    const sent = createGameAction.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(sent.entries())).toMatchObject({ requestId: "req-1", title: "Hoops", sport: "basketball", location: "bric", maxPlayers: "8" });
    expect(sent.has("organizerId")).toBe(false);
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/games/g1?published=1"));
  });

  it("keeps the input and the same request id after a network failure", async () => {
    const user = userEvent.setup();
    createGameAction.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<GameForm mode="create" initial={filled} today="2026-11-06" requestId="req-1" />);
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/won't be published twice/);
    expect(screen.getByLabelText(/^Game title/)).toHaveValue("Hoops");
    createGameAction.mockResolvedValue({ ok: true, gameId: "g1", message: "Game published." });
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect((createGameAction.mock.calls[1][1] as FormData).get("requestId")).toBe("req-1");
  });

  it("uses a rotated request id after an idempotency conflict", async () => {
    const user = userEvent.setup();
    createGameAction.mockResolvedValueOnce({ ok: false, code: "IDEMPOTENCY_CONFLICT", message: "already published", requestId: "req-2", values: filled });
    render(<GameForm mode="create" initial={filled} today="2026-11-06" requestId="req-1" />);
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already published");
    createGameAction.mockResolvedValue({ ok: true, gameId: "g2", message: "Game published." });
    await user.click(screen.getByRole("button", { name: "Publish game" }));
    expect((createGameAction.mock.calls[1][1] as FormData).get("requestId")).toBe("req-2");
  });
});

describe("GameForm (edit)", () => {
  const edit = (participantCount = 3) => (
    <GameForm mode="edit" initial={filled} today="2026-11-06" gameId="g1" version="v1" participantCount={participantCount} />
  );

  it("won't let capacity drop below attendance before asking the server", async () => {
    const user = userEvent.setup();
    render(edit(5));
    const max = screen.getByLabelText(/^Maximum players/);
    expect(max).toHaveAttribute("min", "5");
    await user.clear(max);
    await user.type(max, "4");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText(/5 players have already joined/)).toBeVisible();
    expect(updateGameAction).not.toHaveBeenCalled();
  });

  it("on a version conflict, shows what changed and saves over it only when asked", async () => {
    const user = userEvent.setup();
    updateGameAction.mockResolvedValueOnce({
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This game was changed after you opened this page.",
      values: filled,
      latest: { version: "v2", values: { ...filled, maxPlayers: "12" } },
    });
    render(edit());
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Maximum players: 12");
    expect(push).not.toHaveBeenCalled();

    updateGameAction.mockResolvedValue({ ok: true, gameId: "g1", message: "Changes saved." });
    await user.click(within(alert).getByRole("button", { name: "Save my edits over them" }));
    const sent = updateGameAction.mock.calls[1][1] as FormData;
    expect(sent.get("version")).toBe("v2");
    expect(sent.get("maxPlayers")).toBe("8");
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/games/g1?saved=1"));
  });

  it("can load the latest details instead of saving", async () => {
    const user = userEvent.setup();
    updateGameAction.mockResolvedValueOnce({
      ok: false,
      code: "VERSION_CONFLICT",
      message: "changed",
      values: filled,
      latest: { version: "v2", values: { ...filled, title: "Newer title" } },
    });
    render(edit());
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await user.click(await screen.findByRole("button", { name: "Load the latest details" }));
    expect(screen.getByLabelText(/^Game title/)).toHaveValue("Newer title");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("v2")).toHaveAttribute("name", "version");
  });

  it("says when nothing changed and stays on the page", async () => {
    const user = userEvent.setup();
    updateGameAction.mockResolvedValue({ ok: true, gameId: "g1", message: "Nothing changed, so there was nothing to save.", unchanged: true });
    render(edit());
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Nothing changed, so there was nothing to save.")).toBeVisible();
    expect(push).not.toHaveBeenCalled();
  });

  it("labels the form's cancel as discarding edits, not cancelling the game", () => {
    render(edit());
    expect(screen.getByRole("link", { name: "Discard changes" })).toHaveAttribute("href", "/games/g1");
    expect(screen.getByText(/doesn't call off the game/)).toBeInTheDocument();
  });
});
