"use server";
import { revalidatePath } from "next/cache";
import { AppError } from "@/application/errors";
import { normalizeReportReason, type ReportTargetType } from "@/application/moderation";
import { createModerationRepository } from "@/data/moderation-repository";
import { createServerDataClient } from "@/data/supabase-server";
import { getViewer } from "@/server/session";

export type ReportActionResult = { ok: true; id: string } | { ok: false; code: string; message: string; fieldErrors?: Record<string, string[]> };
export async function submitReportAction(targetType: ReportTargetType, targetId: string, reason: string): Promise<ReportActionResult> {
  const viewer = await getViewer();
  if (viewer.status !== "student") return { ok: false, code: viewer.status === "visitor" ? "UNAUTHENTICATED" : "FORBIDDEN", message: "Your account cannot report content yet." };
  try {
    const result = await createModerationRepository(await createServerDataClient()).submitReport(targetType, targetId, normalizeReportReason(reason));
    return { ok: true, id: result.id };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, code: error.code, message: error.message, fieldErrors: error.fieldErrors };
    return { ok: false, code: "UNAVAILABLE", message: "Reports are temporarily unavailable. Try again." };
  }
}
export async function resolveReportAction(reportId: string, action: "dismiss" | "remove"): Promise<ReportActionResult> {
  const viewer = await getViewer();
  if (viewer.status !== "student" || viewer.profile.role !== "administrator") return { ok: false, code: "FORBIDDEN", message: "Only administrators can resolve reports." };
  try {
    const result = await createModerationRepository(await createServerDataClient()).resolveReport(reportId, action);
    revalidatePath("/", "layout");
    return { ok: true, id: result.id };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, code: error.code, message: error.message };
    return { ok: false, code: "UNAVAILABLE", message: "Moderation is temporarily unavailable. Try again." };
  }
}
