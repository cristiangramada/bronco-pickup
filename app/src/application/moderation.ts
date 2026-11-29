import { AppError } from "./errors";

export type ReportTargetType = "game" | "message";
export type ReportStatus = "pending" | "dismissed" | "removed";
export interface ModerationReport {
  id: string; targetType: ReportTargetType; targetId: string; reason: string; status: ReportStatus;
  createdAt: string; resolvedAt: string | null; resolvedBy: string | null;
  game: { id: string; title: string; status: "active" | "removed"; startsAt: string } | null;
  message: { id: string; body: string; createdAt: string; author: { id: string; displayName: string } } | null;
}
export interface ModerationRepository {
  submitReport(targetType: ReportTargetType, targetId: string, reason: string): Promise<{ id: string }>;
  listReports(status?: "pending" | "resolved" | "all"): Promise<ModerationReport[]>;
  resolveReport(reportId: string, action: "dismiss" | "remove"): Promise<{ id: string; status: ReportStatus; unchanged: boolean }>;
}
export function normalizeReportReason(reason: unknown): string {
  if (typeof reason !== "string") throw new AppError("VALIDATION", "Tell us why you are reporting this content.", { reason: ["Enter a reason."] });
  const value = reason.trim();
  if (value.length < 1 || value.length > 1000) throw new AppError("VALIDATION", "Tell us why you are reporting this content.", { reason: ["Use 1 to 1000 characters."] });
  return value;
}
