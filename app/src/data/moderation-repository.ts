import { z } from "zod";
import type { ModerationReport, ModerationRepository, ReportTargetType } from "@/application/moderation";
import { AppError } from "@/application/errors";
import type { DataClient } from "./client";
import { toAppError } from "./errors";

const reportRow = z.object({
  id: z.uuid(), target_type: z.enum(["game", "message"]), target_id: z.uuid(), reason: z.string(), status: z.enum(["pending", "dismissed", "removed"]),
  created_at: z.string(), resolved_at: z.string().nullable(), resolved_by: z.uuid().nullable(),
  game: z.object({ id: z.uuid(), title: z.string(), status: z.enum(["active", "removed"]), starts_at: z.string() }).nullable(),
  message: z.object({ id: z.uuid(), body: z.string(), created_at: z.string(), author: z.object({ id: z.uuid(), display_name: z.string() }) }).nullable(),
});
function parseRows(data: unknown): ModerationReport[] {
  const parsed = z.object({ items: z.array(reportRow) }).safeParse(data);
  if (!parsed.success) throw new AppError("INTERNAL", "Something went wrong. Please try again.");
  return parsed.data.items.map((r) => ({ id: r.id, targetType: r.target_type, targetId: r.target_id, reason: r.reason, status: r.status, createdAt: r.created_at, resolvedAt: r.resolved_at, resolvedBy: r.resolved_by,
    game: r.game && { id: r.game.id, title: r.game.title, status: r.game.status, startsAt: r.game.starts_at },
    message: r.message && { id: r.message.id, body: r.message.body, createdAt: r.message.created_at, author: { id: r.message.author.id, displayName: r.message.author.display_name } },
  }));
}
export function createModerationRepository(db: DataClient): ModerationRepository {
  return {
    async submitReport(targetType: ReportTargetType, targetId, reason) {
      const { data, error, status } = await db.rpc("submit_report" as never, { p_target_type: targetType, p_target_id: targetId, p_reason: reason } as never);
      if (error) throw toAppError(error, status);
      const parsed = z.object({ id: z.uuid() }).safeParse(data);
      if (!parsed.success) throw new AppError("INTERNAL", "Something went wrong. Please try again.");
      return parsed.data;
    },
    async listReports(filter = "pending") {
      const { data, error, status } = await db.rpc("list_reports" as never, { p_status: filter, p_limit: 100 } as never);
      if (error) throw toAppError(error, status);
      return parseRows(data);
    },
    async resolveReport(reportId, action) {
      const { data, error, status } = await db.rpc("resolve_report" as never, { p_report_id: reportId, p_action: action } as never);
      if (error) throw toAppError(error, status);
      const parsed = z.object({ id: z.uuid(), status: z.enum(["pending", "dismissed", "removed"]), unchanged: z.boolean() }).safeParse(data);
      if (!parsed.success) throw new AppError("INTERNAL", "Something went wrong. Please try again.");
      return parsed.data;
    },
  };
}
