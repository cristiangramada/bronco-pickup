import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParticipationOutcome } from "@/application/participation";
import { ParticipationControl } from "./participation-control";

/**
 * Presentation logic only: which control each committed state shows, busy/double-click handling,
 * the leave confirmation and outcome notices. The actions are fakes here; the real join/leave
 * path is covered by tests/db/participation.test.ts and e2e/participation.spec.ts.
 */

const join = vi.fn<(id: string) => Promise<ParticipationOutcome>>();
const leave = vi.fn<(id: string) => Promise<ParticipationOutcome>>();
vi.mock("./actions", () => ({ joinGameAction: (id: string) => join(id), leaveGameAction: (id: string) => leave(id) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/games/abc" }));

const GAME = "11111111-1111-4111-8111-111111111111";
const committed = { gameId: GAME, isMember: true, changed: true, participantCount: 3, maxPlayers: 4, spotsLeft: 1, status: "open" as const };

beforeAll(() => {
  // jsdom has <dialog> but not its modal methods.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

beforeEach(() => {
  join.mockReset();
  leave.mockReset();
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("ParticipationControl", () => {
  it("open: Join sends only the game id, is busy while pending, and ignores a second click", async () => {
    const pending = deferred<ParticipationOutcome>();
    join.mockReturnValue(pending.promise);
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="open" />);

    const button = screen.getByRole("button", { name: /Join this game/ });
    await userEvent.click(button);
    const busy = screen.getByRole("button", { name: /Joining…/ });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    await userEvent.click(busy);
    expect(join).toHaveBeenCalledTimes(1);
    expect(join).toHaveBeenCalledWith(GAME);

    await act(async () => pending.resolve({ ok: true, kind: "joined", title: "You're in", message: "You're on the player list (3 of 4 players). 1 spot left.", result: committed }));
    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent("You're in");
    // Focus moves to the result so keyboard and screen-reader users hear it.
    await waitFor(() => expect(notice.parentElement).toHaveFocus());
    // The button still reflects the server's committed state (the page re-renders it), not a guess.
    expect(screen.getByRole("button", { name: /Join this game/ })).toBeEnabled();
  });

  it("refusals are explained: full, started, removed", async () => {
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="open" />);
    join.mockResolvedValueOnce({ ok: false, kind: "full", code: "FULL", title: "This game is full", message: "Someone took the last spot." });
    await userEvent.click(screen.getByRole("button", { name: /Join this game/ }));
    expect(await screen.findByText("This game is full")).toBeInTheDocument();

    join.mockResolvedValueOnce({ ok: false, kind: "unavailable", code: "NOT_FOUND", title: "This game isn't available", message: "It may have been removed." });
    await userEvent.click(screen.getByRole("button", { name: /Join this game/ }));
    expect(await screen.findByText("This game isn't available")).toBeInTheDocument();
    expect(screen.queryByText("This game is full")).not.toBeInTheDocument();
  });

  it("a failed request (offline) is reported as unconfirmed, never as joined", async () => {
    join.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="open" />);
    await userEvent.click(screen.getByRole("button", { name: /Join this game/ }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Join not confirmed");
    expect(alert).toHaveTextContent("you won't be added twice");
    expect(screen.getByRole("button", { name: /Join this game/ })).toBeEnabled();
  });

  it("signed out mid-session: offers sign-in", async () => {
    join.mockResolvedValue({ ok: false, kind: "signed_out", code: "UNAUTHENTICATED", title: "You're signed out", message: "Your session has ended." });
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="open" />);
    await userEvent.click(screen.getByRole("button", { name: /Join this game/ }));
    expect(await screen.findByRole("link", { name: "Sign in again" })).toHaveAttribute("href", "/sign-in?next=%2Fgames%2Fabc");
  });

  it("member: Leave asks first; Stay in the game sends nothing", async () => {
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops & friends" state="member" />);
    expect(screen.getByText("You're on the player list")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Leave game" }));
    const dialog = screen.getByRole("dialog", { name: "Leave this game?" });
    expect(dialog).toHaveTextContent("Hoops & friends");
    await userEvent.click(screen.getByRole("button", { name: "Stay in the game" }));
    expect(leave).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("member: confirming Leave sends the game id and shows the committed result", async () => {
    leave.mockResolvedValue({ ok: true, kind: "left", title: "You left this game", message: "Your spot is open.", result: { ...committed, isMember: false } });
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="member" />);
    await userEvent.click(screen.getByRole("button", { name: "Leave game" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(dialog.querySelector("button.text-danger") as HTMLButtonElement);
    expect(leave).toHaveBeenCalledWith(GAME);
    expect(await screen.findByText("You left this game")).toBeInTheDocument();
    expect(join).not.toHaveBeenCalled();
  });

  it("full: a disabled button with the reason", () => {
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="full" />);
    const button = screen.getByRole("button", { name: "Game is full" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Every spot is taken. A spot opens up if a player leaves.");
  });

  it("visitor: a sign-in link back to this game, no join button", () => {
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="visitor" />);
    expect(screen.getByRole("link", { name: /Sign in to join/ })).toHaveAttribute("href", "/sign-in?next=%2Fgames%2Fabc");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it.each(["organizer", "started"] as const)("%s: no join or leave control", (state) => {
    const { container } = render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state={state} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });

  it("profile missing: explains instead of offering a join that would fail", () => {
    render(<ParticipationControl gameId={GAME} gameTitle="Hoops" state="profile_missing" />);
    expect(screen.getByText("Your profile isn't set up yet")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
