import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ModerationReport } from "@/application/moderation";
import { ModerationQueue } from "./moderation-queue";
import { ReportDialog } from "./report-dialog";

/**
 * Presentation logic of the report dialog and the administrator queue. The actions are fakes here;
 * authorization and the real resolve path are covered by tests/db/moderation.test.ts and e2e/moderation.spec.ts.
 */

type Result = { ok: true; id: string } | { ok: false; code: string; message: string };
const submit = vi.fn<(type: string, id: string, reason: string) => Promise<Result>>();
const resolve = vi.fn<(id: string, action: "dismiss" | "remove") => Promise<Result>>();
vi.mock("./actions", () => ({
  submitReportAction: (t: string, i: string, r: string) => submit(t, i, r),
  resolveReportAction: (i: string, a: "dismiss" | "remove") => resolve(i, a),
}));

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
  submit.mockReset();
  resolve.mockReset();
});

const messageReport: ModerationReport = {
  id: "r1", targetType: "message", targetId: "m1", reason: "Insults", status: "pending", createdAt: "2026-12-01T18:00:00.000Z",
  resolvedAt: null, resolvedBy: null, game: null,
  message: { id: "m1", body: "Rude words", createdAt: "2026-12-01T17:59:00.000Z", author: { id: "u1", displayName: "Player One" } },
};
const gameReport: ModerationReport = {
  id: "r2", targetType: "game", targetId: "g2", reason: "Spam game", status: "pending", createdAt: "2026-12-01T18:01:00.000Z",
  resolvedAt: null, resolvedBy: null, game: { id: "g2", title: "Free money pickup", status: "active", startsAt: "2026-12-04T02:00:00.000Z" }, message: null,
};

describe("ReportDialog", () => {
  it("shows the server's refusal and keeps the reason so the student can try again", async () => {
    submit.mockResolvedValueOnce({ ok: false, code: "VALIDATION", message: "Tell us why you are reporting this content." });
    render(<ReportDialog targetType="game" targetId="g2" targetLabel="this game" />);
    await userEvent.click(screen.getByRole("button", { name: "Report" }));
    const dialog = screen.getByRole("dialog", { name: "Report this game" });
    await userEvent.type(within(dialog).getByLabelText(/^Reason/), "x");
    expect(within(dialog).getByText("1/1000 characters")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit report" }));
    expect(await within(dialog).findByText("Report not submitted")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Reason/)).toHaveValue("x");
    expect(submit).toHaveBeenCalledWith("game", "g2", "x");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(dialog).not.toHaveAttribute("open");
  });
});

describe("ModerationQueue", () => {
  it("lists pending reports with their evidence and an empty state", () => {
    const { unmount } = render(<ModerationQueue initialReports={[messageReport, gameReport]} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Message report")).toBeInTheDocument();
    expect(within(items[0]).getByRole("heading", { name: "Message by Player One" })).toBeInTheDocument();
    expect(within(items[0]).getByText("Rude words")).toBeInTheDocument();
    expect(within(items[1]).getByText("Game report")).toBeInTheDocument();
    expect(within(items[1]).getByRole("heading", { name: "Free money pickup" })).toBeInTheDocument();
    unmount();
    render(<ModerationQueue initialReports={[]} />);
    expect(screen.getByText("No pending reports")).toBeInTheDocument();
  });

  it("removes a resolved report from the queue, and keeps it with an error when the action fails", async () => {
    resolve.mockResolvedValueOnce({ ok: false, code: "VERSION_CONFLICT", message: "Another administrator already resolved this report." });
    resolve.mockResolvedValueOnce({ ok: true, id: "r1" });
    resolve.mockResolvedValueOnce({ ok: true, id: "r2" });
    render(<ModerationQueue initialReports={[messageReport, gameReport]} />);

    await userEvent.click(within(screen.getAllByRole("listitem")[0]).getByRole("button", { name: "Review" }));
    let dialog = screen.getByRole("dialog", { name: "Review report" });
    expect(within(dialog).getByText("Rude words")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove content" }));
    expect(await screen.findByText("Another administrator already resolved this report.")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    await userEvent.click(within(dialog).getByRole("button", { name: "Remove content" }));
    expect(await screen.findAllByRole("listitem")).toHaveLength(1);
    expect(resolve).toHaveBeenLastCalledWith("r1", "remove");

    await userEvent.click(within(screen.getByRole("listitem")).getByRole("button", { name: "Review" }));
    dialog = screen.getByRole("dialog", { name: "Review report" });
    expect(within(dialog).getByText("Free money pickup")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Dismiss report" }));
    expect(await screen.findByText("No pending reports")).toBeInTheDocument();
    expect(resolve).toHaveBeenLastCalledWith("r2", "dismiss");
  });
});
