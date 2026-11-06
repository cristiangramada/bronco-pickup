import type { GameSummary } from "@/application/dto";

/**
 * SAMPLE DATA for the labeled design preview only (/preview). Not real games, not persisted, and
 * never used by discovery, details or My Games.
 */
export const SAMPLE_GAMES: GameSummary[] = [
  {
    id: "sample-1",
    title: "Sunset Doubles Tennis",
    sport: "tennis",
    startsAt: "2026-11-14T00:30:00Z",
    location: "tennis_courts",
    skillLevel: "intermediate",
    atmosphere: "casual",
    participantCount: 3,
    maxPlayers: 4,
    status: "open",
    organizerName: "Sample Organizer",
  },
  {
    id: "sample-2",
    title: "Lunchtime 3v3 Basketball",
    sport: "basketball",
    startsAt: "2026-11-12T20:00:00Z",
    location: "bric",
    skillLevel: "all_levels",
    atmosphere: "competitive",
    participantCount: 6,
    maxPlayers: 6,
    status: "full",
    organizerName: "Sample Organizer",
  },
  {
    id: "sample-3",
    title: "Commons Pickup Soccer",
    sport: "soccer",
    startsAt: "2026-11-15T18:00:00Z",
    location: "bronco_commons",
    skillLevel: "beginner",
    atmosphere: "casual",
    participantCount: 5,
    maxPlayers: 14,
    status: "open",
    organizerName: "Sample Organizer",
  },
  {
    id: "sample-4",
    title: "Advanced Pickleball Ladder (visitor view)",
    sport: "pickleball",
    startsAt: "2026-11-16T01:00:00Z",
    location: "tennis_courts",
    skillLevel: "advanced",
    atmosphere: "competitive",
    participantCount: 2,
    maxPlayers: 8,
    status: "open",
    // A03: visitors see counts only, so the organizer name is withheld.
    organizerName: null,
  },
];
