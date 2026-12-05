import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameMessage, MessageCursor, MessagePage } from "@/application/messages";
import { MessageRoom } from "./message-room";

/**
 * Presentation logic of the game room: rendering, sending with a stable request id, polling and
 * older pages. The actions are fakes here; the real path is covered by tests/db/game-rpcs.test.ts
 * and e2e/messaging.spec.ts.
 */

type SendResult = { ok: true; message: GameMessage & { unchanged: boolean } } | { ok: false; code: string; message: string };
type PageResult = { ok: true; page: MessagePage } | { ok: false; code: string; message: string };

const send = vi.fn<(gameId: string, body: string, requestId: string) => Promise<SendResult>>();
const latest = vi.fn<(gameId: string) => Promise<PageResult>>();
const older = vi.fn<(gameId: string, cursor: MessageCursor) => Promise<PageResult>>();
const report = vi.fn<(type: string, id: string, reason: string) => Promise<{ ok: true; id: string } | { ok: false; code: string; message: string }>>();
vi.mock("./actions", () => ({
  sendGameMessageAction: (g: string, b: string, r: string) => send(g, b, r),
  loadLatestMessagesAction: (g: string) => latest(g),
  loadOlderMessagesAction: (g: string, c: MessageCursor) => older(g, c),
}));
vi.mock("@/features/moderation/actions", () => ({ submitReportAction: (t: string, i: string, r: string) => report(t, i, r) }));

const GAME = "11111111-1111-4111-8111-111111111111";
const author = { id: "u1", displayName: "Player One", avatarPath: null };
function message(id: string, body: string, minute: number): GameMessage {
  return { id, gameId: GAME, body, createdAt: `2026-12-01T18:${String(minute).padStart(2, "0")}:00.000Z`, author };
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

beforeEach(() => {
  send.mockReset();
  latest.mockReset();
  older.mockReset();
  report.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const bodies = () => screen.queryAllByRole("listitem").map((item) => item.querySelector("p")?.textContent);

describe("MessageRoom", () => {
  it("shows messages as plain text in order, with an empty state and a closed notice when posting is over", () => {
    const { unmount } = render(
      <MessageRoom gameId={GAME} initialMessages={[message("m1", '<img src=x onerror="alert(1)">', 1), message("m2", "See you there", 2)]} initialNextCursor={null} canPost />,
    );
    expect(bodies()).toEqual(['<img src=x onerror="alert(1)">', "See you there"]);
    expect(document.querySelector("img[onerror]")).toBeNull();
    expect(screen.getAllByText("Player One")).toHaveLength(2);
    expect(screen.getByLabelText("Message players")).toBeEnabled();
    unmount();

    render(<MessageRoom gameId={GAME} initialMessages={[]} initialNextCursor={null} canPost={false} />);
    expect(screen.getByText("No messages yet")).toBeInTheDocument();
    expect(screen.getByText("Messaging is closed")).toBeInTheDocument();
    expect(screen.queryByLabelText("Message players")).toBeNull();
  });

  it("refuses an empty message without calling the server", async () => {
    render(<MessageRoom gameId={GAME} initialMessages={[]} initialNextCursor={null} canPost />);
    await userEvent.type(screen.getByLabelText("Message players"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(screen.getByText("Enter a message before sending.")).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("sends the trimmed text, clears the box and shows the saved message", async () => {
    send.mockResolvedValue({ ok: true, message: { ...message("m9", "On my way", 9), unchanged: false } });
    render(<MessageRoom gameId={GAME} initialMessages={[message("m1", "Hi", 1)]} initialNextCursor={null} canPost />);
    await userEvent.type(screen.getByLabelText("Message players"), "  On my way  ");
    expect(screen.getByText("Plain text only · 13/2000")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(send).toHaveBeenCalledWith(GAME, "On my way", expect.stringMatching(/^[0-9a-f-]{36}$/));
    expect(await screen.findByText("On my way")).toBeInTheDocument();
    expect(screen.getByLabelText("Message players")).toHaveValue("");
    expect(bodies()).toEqual(["Hi", "On my way"]);
  });

  it("keeps the text and reuses the request id after a failure, then starts a new id for the next message", async () => {
    send
      .mockResolvedValueOnce({ ok: false, code: "UNAVAILABLE", message: "Messages are temporarily unavailable. Try again." })
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ ok: true, message: { ...message("m2", "Retry me", 2), unchanged: false } })
      .mockResolvedValueOnce({ ok: true, message: { ...message("m3", "Next one", 3), unchanged: false } });
    render(<MessageRoom gameId={GAME} initialMessages={[]} initialNextCursor={null} canPost />);
    const box = screen.getByLabelText("Message players");
    const sendButton = screen.getByRole("button", { name: "Send message" });

    await userEvent.type(box, "Retry me");
    await userEvent.click(sendButton);
    expect(await screen.findByText("Messages are temporarily unavailable. Try again.")).toBeInTheDocument();
    expect(box).toHaveValue("Retry me");
    await userEvent.click(sendButton);
    expect(await screen.findByText("Messages are temporarily unavailable. Try again.")).toBeInTheDocument();
    await userEvent.click(sendButton);
    expect(await screen.findByText("Retry me")).toBeInTheDocument();
    const ids = send.mock.calls.map((call) => call[2]);
    expect(new Set(ids).size).toBe(1);
    expect(screen.queryByText("Message not sent")).toBeNull();

    await userEvent.type(box, "Next one");
    await userEvent.click(sendButton);
    expect(await screen.findByText("Next one")).toBeInTheDocument();
    expect(send.mock.calls[3][2]).not.toBe(ids[0]);
  });

  it("polls every 4 seconds: new messages appear, removed ones disappear, older loaded history stays", async () => {
    vi.useFakeTimers();
    const oldest = message("m0", "From the older page", 0);
    const kept = message("m1", "Still here", 1);
    const removed = message("m2", "Removed by an administrator", 2);
    const fresh = message("m3", "Brand new", 3);
    latest
      .mockResolvedValueOnce({ ok: true, page: { items: [kept, fresh], nextCursor: { createdAt: kept.createdAt, id: kept.id } } })
      .mockResolvedValueOnce({ ok: false, code: "UNAVAILABLE", message: "down" })
      .mockResolvedValueOnce({ ok: true, page: { items: [], nextCursor: null } });
    const { unmount } = render(<MessageRoom gameId={GAME} initialMessages={[oldest, kept, removed]} initialNextCursor={null} canPost />);

    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(latest).toHaveBeenCalledWith(GAME);
    expect(bodies()).toEqual(["From the older page", "Still here", "Brand new"]);
    // The poll learned there is older history; the room offers it.
    expect(screen.getByRole("button", { name: "Load older messages" })).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(bodies()).toEqual(["From the older page", "Still here", "Brand new"]);

    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(screen.getByText("No messages yet")).toBeInTheDocument();

    unmount();
    await act(() => vi.advanceTimersByTimeAsync(8_000));
    expect(latest).toHaveBeenCalledTimes(3);
  });

  it("loads older pages in order and reports a failed load", async () => {
    const cursor = { createdAt: "2026-12-01T18:05:00.000Z", id: "m5" };
    older
      .mockResolvedValueOnce({ ok: true, page: { items: [message("m3", "Older B", 3), message("m4", "Older A", 4)], nextCursor: { createdAt: "2026-12-01T18:03:00.000Z", id: "m3" } } })
      .mockResolvedValueOnce({ ok: false, code: "NOT_FOUND", message: "This game room isn't available." })
      .mockResolvedValueOnce({ ok: true, page: { items: [message("m1", "Oldest", 1)], nextCursor: null } });
    render(<MessageRoom gameId={GAME} initialMessages={[message("m5", "Latest", 5)]} initialNextCursor={cursor} canPost />);

    const loadButton = () => screen.findByRole("button", { name: "Load older messages" });
    fireEvent.click(await loadButton());
    expect(await screen.findByText("Older A")).toBeInTheDocument();
    expect(older).toHaveBeenLastCalledWith(GAME, cursor);
    expect(bodies()).toEqual(["Older B", "Older A", "Latest"]);

    fireEvent.click(await loadButton());
    expect(await screen.findByText("This game room isn't available.")).toBeInTheDocument();

    fireEvent.click(await loadButton());
    expect(await screen.findByText("Oldest")).toBeInTheDocument();
    expect(older).toHaveBeenLastCalledWith(GAME, { createdAt: "2026-12-01T18:03:00.000Z", id: "m3" });
    expect(screen.queryByRole("button", { name: "Load older messages" })).toBeNull();
  });

  it("each message can be reported from the room", async () => {
    report.mockResolvedValue({ ok: true, id: "r1" });
    render(<MessageRoom gameId={GAME} initialMessages={[message("m1", "Rude words", 1)]} initialNextCursor={null} canPost />);
    await userEvent.click(within(screen.getByRole("listitem")).getByRole("button", { name: "Report" }));
    const dialog = screen.getByRole("dialog", { name: "Report this message" });
    await userEvent.type(within(dialog).getByLabelText(/^Reason/), "Insults");
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit report" }));
    expect(await within(dialog).findByText("Report submitted")).toBeInTheDocument();
    expect(report).toHaveBeenCalledWith("message", "m1", "Insults");
  });
});
