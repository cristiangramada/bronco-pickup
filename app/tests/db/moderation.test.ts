import { beforeAll, describe, expect, it } from "vitest";
import { createGameRepository, createParticipationRepository } from "@/data/game-repository";
import { createMessageRepository } from "@/data/message-repository";
import { createModerationRepository } from "@/data/moderation-repository";
import { anon, createStudent, gameInput, newRequestId, privileged, type Student } from "./helpers";

// FR-12 / D09: students report games and messages they can see; only administrators list and
// resolve reports. Reports stay default-deny tables; these RPCs are the only path.

let organizer: Student;
let player: Student;
let outsider: Student;
let admin: Student;

beforeAll(async () => {
  [organizer, player, outsider, admin] = await Promise.all([
    createStudent("mod-organizer", { displayName: "Mod Organizer" }),
    createStudent("mod-player"),
    createStudent("mod-outsider"),
    createStudent("mod-admin"),
  ]);
  await privileged.makeAdministrator(admin.email);
});

async function gameWithMessage(title: string) {
  const game = await createGameRepository(organizer.db).createGame(gameInput({ title }), newRequestId());
  await createParticipationRepository(player.db).joinGame(game.id);
  const message = await createMessageRepository(organizer.db).sendMessage(game.id, `${title} message`, newRequestId());
  return { game, message };
}

async function reportRow(id: string) {
  const { rows } = await privileged.query("select status, resolved_by, reporter_id, reason from public.reports where id = $1", [id]);
  return rows[0];
}

describe("submit_report", () => {
  it("records one report per student and target, with the reporter taken from the session", async () => {
    const { game, message } = await gameWithMessage("Report once");
    const reports = createModerationRepository(player.db);
    const first = await reports.submitReport("message", message.id, "  Rude message  ");
    const again = await reports.submitReport("message", message.id, "Still rude");
    expect(again.id).toBe(first.id);
    expect(await reportRow(first.id)).toEqual({ status: "pending", resolved_by: null, reporter_id: player.id, reason: "Rude message" });

    const gameReport = await createModerationRepository(outsider.db).submitReport("game", game.id, "Spam listing");
    expect((await reportRow(gameReport.id)).reporter_id).toBe(outsider.id);
  });

  it("refuses messages the student can't read, removed games, unknown targets and bad reasons", async () => {
    const { game, message } = await gameWithMessage("Report limits");
    const outsiderReports = createModerationRepository(outsider.db);
    await expect(outsiderReports.submitReport("message", message.id, "I can't see this")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(outsiderReports.submitReport("game", crypto.randomUUID(), "Missing")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(outsiderReports.submitReport("game", game.id, "   ")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(outsiderReports.submitReport("game", game.id, "x".repeat(1001))).rejects.toMatchObject({ code: "VALIDATION" });

    await privileged.removeGame(game.id, admin.id);
    await expect(outsiderReports.submitReport("game", game.id, "Already gone")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("isn't available to visitors", async () => {
    const { game } = await gameWithMessage("Visitor report");
    await expect(createModerationRepository(anon()).submitReport("game", game.id, "Visitor")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
});

describe("list_reports and resolve_report", () => {
  it("are refused to students who aren't administrators", async () => {
    const { message } = await gameWithMessage("Student moderator");
    const { id } = await createModerationRepository(player.db).submitReport("message", message.id, "Please review");
    const studentReports = createModerationRepository(player.db);
    await expect(studentReports.listReports("pending")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(studentReports.resolveReport(id, "remove")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await reportRow(id)).status).toBe("pending");
  });

  it("lists pending reports with their evidence and honours the page size", async () => {
    const { game, message } = await gameWithMessage("Admin queue");
    const player1 = await createModerationRepository(player.db).submitReport("message", message.id, "Queue message");
    await createModerationRepository(outsider.db).submitReport("game", game.id, "Queue game");

    const pending = await createModerationRepository(admin.db).listReports("pending");
    const listed = pending.find((report) => report.id === player1.id);
    expect(listed).toMatchObject({ targetType: "message", targetId: message.id, reason: "Queue message", status: "pending" });
    expect(listed?.message).toMatchObject({ body: "Admin queue message", author: { id: organizer.id, displayName: "Mod Organizer" } });

    const res = await admin.db.rpc("list_reports", { p_status: "pending", p_limit: 1 });
    expect(res.error).toBeNull();
    expect((res.data as { items: unknown[] }).items).toHaveLength(1);
  });

  it("removing a message hides it from the room, records the administrator and is safe to repeat", async () => {
    const { game, message } = await gameWithMessage("Remove message");
    await createMessageRepository(player.db).sendMessage(game.id, "This one stays", newRequestId());
    const { id } = await createModerationRepository(player.db).submitReport("message", message.id, "Remove it");
    const adminReports = createModerationRepository(admin.db);

    expect(await adminReports.resolveReport(id, "remove")).toMatchObject({ id, status: "removed", unchanged: false });
    expect(await reportRow(id)).toMatchObject({ status: "removed", resolved_by: admin.id });
    const { rows } = await privileged.query("select removed_by from public.messages where id = $1 and removed_at is not null", [message.id]);
    expect(rows).toEqual([{ removed_by: admin.id }]);
    const room = await createMessageRepository(player.db).listMessages(game.id);
    expect(room.items.map((m) => m.body)).toEqual(["This one stays"]);

    expect(await adminReports.resolveReport(id, "remove")).toMatchObject({ id, status: "removed", unchanged: true });
    await expect(adminReports.resolveReport(id, "dismiss")).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("removing a game takes it out of discovery; dismissing leaves content in place", async () => {
    const removed = await gameWithMessage("Remove game");
    const kept = await gameWithMessage("Keep game");
    const reports = createModerationRepository(outsider.db);
    const removeReport = await reports.submitReport("game", removed.game.id, "Fake game");
    const keepReport = await reports.submitReport("game", kept.game.id, "Not sure");
    const adminReports = createModerationRepository(admin.db);

    await adminReports.resolveReport(removeReport.id, "remove");
    await adminReports.resolveReport(keepReport.id, "dismiss");

    const { rows } = await privileged.query("select id, status, removed_by from public.games where id = any($1::uuid[]) order by title", [[removed.game.id, kept.game.id]]);
    expect(rows).toEqual([
      { id: kept.game.id, status: "active", removed_by: null },
      { id: removed.game.id, status: "removed", removed_by: admin.id },
    ]);
    expect(await reportRow(keepReport.id)).toMatchObject({ status: "dismissed", resolved_by: admin.id });
    await expect(createGameRepository(outsider.db).getGame(removed.game.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
