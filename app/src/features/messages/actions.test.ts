import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/application/errors";

const viewer = vi.fn();
const listMessages = vi.fn();
const sendMessage = vi.fn();
const createServerDataClient = vi.fn(async () => ({}));
const createMessageRepository = vi.fn(() => ({ listMessages, sendMessage }));

vi.mock("@/server/session", () => ({ getViewer: () => viewer() }));
vi.mock("@/data/supabase-server", () => ({ createServerDataClient: () => createServerDataClient() }));
vi.mock("@/data/message-repository", () => ({ createMessageRepository: () => createMessageRepository() }));

const { loadLatestMessagesAction, loadOlderMessagesAction, sendGameMessageAction } = await import("./actions");

const student = { status: "student", userId: "u1", email: "u1@cpp.edu", profile: { displayName: "Player One", avatarPath: null, role: "student" } };
const page = { items: [], nextCursor: null };

beforeEach(() => {
  vi.clearAllMocks();
  viewer.mockResolvedValue(student);
  createServerDataClient.mockResolvedValue({});
  listMessages.mockResolvedValue(page);
  sendMessage.mockResolvedValue({ id: "m1", gameId: "g1", body: "hello", createdAt: "2026-01-01", author: student.profile, unchanged: false });
});

describe("message actions", () => {
  it("sends a normalized message with the request id", async () => {
    const result = await sendGameMessageAction("g1", " hello ", "r1");
    expect(result).toMatchObject({ ok: true, message: { body: "hello", author: { id: "u1" } } });
    expect(sendMessage).toHaveBeenCalledWith("g1", "hello", "r1");
  });

  it("loads latest and older pages", async () => {
    const cursor = { createdAt: "2026-01-01", id: "m0" };
    expect(await loadLatestMessagesAction("g1")).toMatchObject({ ok: true, page });
    expect(await loadOlderMessagesAction("g1", cursor)).toMatchObject({ ok: true, page });
    expect(listMessages).toHaveBeenNthCalledWith(1, "g1");
    expect(listMessages).toHaveBeenNthCalledWith(2, "g1", cursor);
  });

  it("blocks visitors and profile-incomplete accounts", async () => {
    viewer.mockResolvedValueOnce({ status: "visitor" });
    expect(await loadLatestMessagesAction("g1")).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    viewer.mockResolvedValueOnce({ status: "profile_missing", userId: "u1", email: "u1@cpp.edu" });
    expect(await sendGameMessageAction("g1", "hello", "r1")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(listMessages).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("returns validation, domain and unavailable errors", async () => {
    expect(await sendGameMessageAction("g1", "", "r1")).toMatchObject({ ok: false, code: "VALIDATION" });
    sendMessage.mockRejectedValueOnce(new AppError("STARTED", "The game has started."));
    expect(await sendGameMessageAction("g1", "hello", "r1")).toMatchObject({ ok: false, code: "STARTED" });
    listMessages.mockRejectedValueOnce(new Error("offline"));
    expect(await loadLatestMessagesAction("g1")).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    sendMessage.mockRejectedValueOnce(new Error("offline"));
    expect(await sendGameMessageAction("g1", "hello", "r1")).toMatchObject({ ok: false, code: "UNAVAILABLE" });
    listMessages.mockRejectedValueOnce(new AppError("NOT_FOUND", "No messages."));
    expect(await loadOlderMessagesAction("g1", { createdAt: "2026-01-01", id: "m0" })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    listMessages.mockRejectedValueOnce(new Error("offline"));
    expect(await loadOlderMessagesAction("g1", { createdAt: "2026-01-01", id: "m0" })).toMatchObject({ ok: false, code: "UNAVAILABLE" });
  });
});
