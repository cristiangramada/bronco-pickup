import { z } from "zod";
import type { GameDetail, ParticipationResult } from "@/application/dto";
import { AppError } from "@/application/errors";
import type { GameInput } from "@/application/ports";
import { ATMOSPHERES, CAMPUS_TIME_ZONE, LOCATION_IDS, SKILL_LEVELS, SPORT_IDS } from "@/domain/vocabulary";

/** Runtime validation of RPC JSON results, so schema drift fails loudly instead of rendering junk. */

const timestamp = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "timestamp");
const iso = (v: string) => new Date(v).toISOString();

const person = z.object({ id: z.uuid(), display_name: z.string(), avatar_path: z.string().nullable() });
const liveStatus = z.enum(["open", "full", "past"]);

const gameDetailRow = z.object({
  id: z.uuid(),
  title: z.string(),
  sport: z.enum(SPORT_IDS),
  description: z.string(),
  starts_at: timestamp,
  location: z.enum(LOCATION_IDS),
  skill_level: z.enum(SKILL_LEVELS.map((s) => s.id)),
  atmosphere: z.enum(ATMOSPHERES.map((a) => a.id)),
  max_players: z.number().int(),
  participant_count: z.number().int(),
  spots_left: z.number().int(),
  status: liveStatus,
  created_at: timestamp,
  updated_at: timestamp,
  is_updated: z.boolean(),
  viewer: z.object({ is_organizer: z.boolean(), is_member: z.boolean() }).nullable(),
  organizer: person.nullable(),
  participants: z.array(person.extend({ is_organizer: z.boolean() })).nullable(),
});

const participationRow = z.object({
  game_id: z.uuid(),
  is_member: z.boolean(),
  changed: z.boolean(),
  participant_count: z.number().int(),
  max_players: z.number().int(),
  spots_left: z.number().int(),
  status: liveStatus,
});

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new AppError("INTERNAL", "Something went wrong. Please try again.");
  return result.data;
}

export function toGameDetail(data: unknown): GameDetail {
  const row = parse(gameDetailRow, data);
  return {
    id: row.id,
    title: row.title,
    sport: row.sport as GameDetail["sport"],
    description: row.description,
    startsAt: iso(row.starts_at),
    location: row.location as GameDetail["location"],
    skillLevel: row.skill_level as GameDetail["skillLevel"],
    atmosphere: row.atmosphere as GameDetail["atmosphere"],
    maxPlayers: row.max_players,
    participantCount: row.participant_count,
    spotsLeft: row.spots_left,
    status: row.status,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    isUpdated: row.is_updated,
    version: row.updated_at,
    viewer: row.viewer ? { isOrganizer: row.viewer.is_organizer, isMember: row.viewer.is_member } : null,
    organizer: row.organizer
      ? { id: row.organizer.id, displayName: row.organizer.display_name, avatarPath: row.organizer.avatar_path }
      : null,
    participants: row.participants
      ? row.participants.map((p) => ({ id: p.id, displayName: p.display_name, avatarPath: p.avatar_path, isOrganizer: p.is_organizer }))
      : null,
  };
}

export function toParticipationResult(data: unknown): ParticipationResult {
  const row = parse(participationRow, data);
  return {
    gameId: row.game_id,
    isMember: row.is_member,
    changed: row.changed,
    participantCount: row.participant_count,
    maxPlayers: row.max_players,
    spotsLeft: row.spots_left,
    status: row.status,
  };
}

/** Wire format accepted by create_game / update_game (snake_case, campus timezone made explicit). */
export function toGameInputPayload(input: GameInput) {
  return {
    title: input.title,
    sport: input.sport,
    description: input.description,
    local_date: input.localDate,
    local_time: input.localTime,
    timezone: CAMPUS_TIME_ZONE,
    utc_offset: input.utcOffset ?? null,
    location: input.location,
    skill_level: input.skillLevel,
    atmosphere: input.atmosphere,
    max_players: input.maxPlayers,
  };
}
