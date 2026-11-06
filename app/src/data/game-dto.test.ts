import { describe, expect, it } from "vitest";
import { toGameDetail, toGameInputPayload, toParticipationResult } from "./game-dto";

const visitorRow = {
  id: "7d4f8f2e-2a43-4c1b-9b1e-1f6f1c2b3a4d",
  title: "Doubles Tennis",
  sport: "tennis",
  description: "Bring a racquet.",
  starts_at: "2026-11-07T00:00:00+00:00",
  location: "tennis_courts",
  skill_level: "intermediate",
  atmosphere: "casual",
  max_players: 4,
  participant_count: 3,
  spots_left: 1,
  status: "open",
  created_at: "2026-11-05T19:00:00.123456+00:00",
  updated_at: "2026-11-05T19:30:00.654321+00:00",
  is_updated: true,
  viewer: null,
  organizer: null,
  participants: null,
};

describe("toGameDetail", () => {
  it("maps a visitor (counts-only) row and keeps the exact version token", () => {
    const d = toGameDetail(visitorRow);
    expect(d).toMatchObject({ sport: "tennis", location: "tennis_courts", participantCount: 3, spotsLeft: 1, organizer: null, participants: null, viewer: null });
    expect(d.startsAt).toBe("2026-11-07T00:00:00.000Z");
    expect(d.version).toBe("2026-11-05T19:30:00.654321+00:00");
  });

  it("maps the student projection", () => {
    const person = { id: "0b8a3b1e-9a5c-4f6e-8d3a-2c1b0a9f8e7d", display_name: "Organizer A", avatar_path: null };
    const d = toGameDetail({
      ...visitorRow,
      viewer: { is_organizer: true, is_member: true },
      organizer: person,
      participants: [{ ...person, is_organizer: true }],
    });
    expect(d.viewer).toEqual({ isOrganizer: true, isMember: true });
    expect(d.organizer).toEqual({ id: person.id, displayName: "Organizer A", avatarPath: null });
    expect(d.participants).toEqual([{ id: person.id, displayName: "Organizer A", avatarPath: null, isOrganizer: true }]);
  });

  it("rejects unexpected shapes with a generic INTERNAL error", () => {
    expect(() => toGameDetail({ ...visitorRow, sport: "curling" })).toThrow(expect.objectContaining({ code: "INTERNAL" }));
    expect(() => toGameDetail({ ...visitorRow, status: "removed" })).toThrow(expect.objectContaining({ code: "INTERNAL" }));
    expect(() => toGameDetail(null)).toThrow(expect.objectContaining({ code: "INTERNAL" }));
  });
});

describe("toParticipationResult", () => {
  it("maps committed participation state", () => {
    expect(
      toParticipationResult({ game_id: visitorRow.id, is_member: true, changed: false, participant_count: 4, max_players: 4, spots_left: 0, status: "full" }),
    ).toEqual({ gameId: visitorRow.id, isMember: true, changed: false, participantCount: 4, maxPlayers: 4, spotsLeft: 0, status: "full" });
  });
});

describe("toGameInputPayload", () => {
  it("sends snake_case fields with the campus timezone", () => {
    expect(
      toGameInputPayload({
        title: "T", sport: "soccer", description: "D", localDate: "2026-11-20", localTime: "09:00",
        location: "bronco_commons", skillLevel: "beginner", atmosphere: "competitive", maxPlayers: 12,
      }),
    ).toEqual({
      title: "T", sport: "soccer", description: "D", local_date: "2026-11-20", local_time: "09:00",
      timezone: "America/Los_Angeles", utc_offset: null, location: "bronco_commons", skill_level: "beginner",
      atmosphere: "competitive", max_players: 12,
    });
  });
});
