import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/application/errors";

const viewer = vi.fn();
const submitReport = vi.fn();
const resolveReport = vi.fn();
const createServerDataClient = vi.fn(async () => ({}));
const createModerationRepository = vi.fn(() => ({ submitReport, resolveReport }));
const revalidatePath = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("@/server/session", () => ({ getViewer: () => viewer() }));
vi.mock("@/data/supabase-server", () => ({ createServerDataClient: () => createServerDataClient() }));
vi.mock("@/data/moderation-repository", () => ({ createModerationRepository: () => createModerationRepository() }));

const { resolveReportAction, submitReportAction } = await import("./actions");

const student = { status: "student", userId: "u1", email: "u1@cpp.edu", profile: { displayName: "Player One", avatarPath: null, role: "student" } };
const admin = { ...student, profile: { ...student.profile, role: "administrator" } };

beforeEach(() => {
  vi.clearAllMocks();
  viewer.mockResolvedValue(student);
  createServerDataClient.mockResolvedValue({});
  submitReport.mockResolvedValue({ id: "r1" });
  resolveReport.mockResolvedValue({ id: "r1", status: "dismissed", unchanged: false });
});

describe("moderation actions", () => {
  it("submits a normalized report", async () => {
    expect(await submitReportAction("message", "m1", "  spam  ")).toEqual({ ok: true, id: "r1" });
    expect(submitReport).toHaveBeenCalledWith("message", "m1", "spam");
  });

  it("requires an administrator to resolve reports and revalidates after success", async () => {
    expect(await resolveReportAction("r1", "dismiss")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    viewer.mockResolvedValueOnce(admin);
    expect(await resolveReportAction("r1", "remove")).toEqual({ ok: true, id: "r1" });
    expect(resolveReport).toHaveBeenCalledWith("r1", "remove");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("maps validation and unavailable errors", async () => {
    expect(await submitReportAction("message", "m1", "")).toMatchObject({ ok: false, code: "VALIDATION" });
    submitReport.mockRejectedValueOnce(new AppError("VERSION_CONFLICT", "Already reported."));
    expect(await submitReportAction("message", "m1", "spam")).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    viewer.mockResolvedValueOnce(admin);
    resolveReport.mockRejectedValueOnce(new Error("offline"));
    expect(await resolveReportAction("r1", "remove")).toMatchObject({ ok: false, code: "UNAVAILABLE" });
  });
});
