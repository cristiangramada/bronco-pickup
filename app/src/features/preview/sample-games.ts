import type { GameSummary } from "@/application/dto";

/**
 * SAMPLE DATA for the labeled design preview only (/preview). Not real games, not persisted, and
 * never used by discovery, details or My Games.
 */
export const SAMPLE_GAMES: GameSummary[] = [
  {
    id: "sample-1",
    title: "Sunset Doubles Tennis",
    sport: "Tennis",
    startsAt: "2026-11-14T00:30:00Z",
    location: "Kellogg Courts",
    skillLevel: "Intermediate",
    atmosphere: "Casual",
    participantCount: 3,
    maxPlayers: 4,
    status: "open",
    organizerName: "Sample Organizer",
  },
  {
    id: "sample-2",
    title: "Lunchtime 3v3 Basketball",
    sport: "Basketball",
    startsAt: "2026-11-12T20:00:00Z",
    location: "BRIC Courts",
    skillLevel: "All levels",
    atmosphere: "Competitive",
    participantCount: 6,
    maxPlayers: 6,
    status: "full",
    organizerName: "Sample Organizer",
  },
  {
    id: "sample-3",
    title: "Quad Pickup Soccer",
    sport: "Soccer",
    startsAt: "2026-11-15T18:00:00Z",
    location: "University Quad",
    skillLevel: "Beginner",
    atmosphere: "Casual",
    participantCount: 5,
    maxPlayers: 14,
    status: "open",
    organizerName: "Sample Organizer",
  },
];
