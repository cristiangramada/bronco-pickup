import type { DisplayGameStatus } from "@/domain/game-status";
import type { Atmosphere, Location, SkillLevel, Sport } from "@/domain/vocabulary";

/**
 * Data shapes passed from application services to presentation.
 * Dates are ISO UTC strings (contracts: "never relative prototype strings").
 */
export interface GameSummary {
  id: string;
  title: string;
  sport: Sport;
  startsAt: string;
  location: Location;
  skillLevel: SkillLevel;
  atmosphere: Atmosphere;
  participantCount: number;
  maxPlayers: number;
  status: DisplayGameStatus;
  organizerName: string;
}
