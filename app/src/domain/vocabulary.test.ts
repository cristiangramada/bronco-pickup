import { describe, expect, it } from "vitest";
import {
  ATMOSPHERES,
  LOCATION_IDS,
  LOCATION_SPORTS,
  LOCATIONS,
  PROFILE_SKILL_LEVELS,
  SKILL_LEVELS,
  SPORT_IDS,
  SPORTS,
  isAtmosphere,
  isLocation,
  isProfileSkillLevel,
  isSkillLevel,
  isSport,
  isSportOfferedAt,
  locationLabel,
  skillLevelLabel,
  sportLabel,
  sportsAt,
} from "./vocabulary";

describe("A07 locations and sports", () => {
  it("has 4 locations and 13 sports", () => {
    expect(LOCATIONS).toHaveLength(4);
    expect(SPORTS).toHaveLength(13);
  });

  it("the sport list is exactly the union of the location offerings", () => {
    const union = new Set(Object.values(LOCATION_SPORTS).flat());
    expect([...union].sort()).toEqual([...SPORT_IDS].sort());
  });

  it("maps every location and only known sports", () => {
    expect(Object.keys(LOCATION_SPORTS).sort()).toEqual([...LOCATION_IDS].sort());
    for (const sports of Object.values(LOCATION_SPORTS)) for (const s of sports) expect(isSport(s)).toBe(true);
  });

  it("checks the location→sport mapping", () => {
    expect(isSportOfferedAt("tennis_courts", "tennis")).toBe(true);
    expect(isSportOfferedAt("tennis_courts", "basketball")).toBe(false);
    expect(isSportOfferedAt("bronco_commons", "badminton")).toBe(true);
    expect(sportsAt("tennis_courts")).toEqual(["pickleball", "tennis"]);
  });

  it("exposes labels and rejects unknown values", () => {
    expect(sportLabel("indoor_soccer")).toBe("Indoor Soccer");
    expect(locationLabel("auxiliary_athletics_field")).toBe("Auxiliary Athletics Field");
    expect(isLocation("Kellogg Courts")).toBe(false);
    expect(isSport("Tennis")).toBe(false);
    expect(isSport(undefined)).toBe(false);
  });
});

describe("A08 skill levels and atmosphere", () => {
  it("game skill includes Advanced and All levels", () => {
    expect(SKILL_LEVELS.map((s) => s.label)).toEqual(["Beginner", "Intermediate", "Advanced", "All levels"]);
    expect(skillLevelLabel("all_levels")).toBe("All levels");
    expect(isSkillLevel("advanced")).toBe(true);
  });

  it("profile skill has no All levels", () => {
    expect(PROFILE_SKILL_LEVELS.map((s) => s.id)).toEqual(["beginner", "intermediate", "advanced"]);
    expect(isProfileSkillLevel("all_levels")).toBe(false);
  });

  it("atmosphere is Casual or Competitive", () => {
    expect(ATMOSPHERES.map((a) => a.id)).toEqual(["casual", "competitive"]);
    expect(isAtmosphere("chill")).toBe(false);
  });
});
