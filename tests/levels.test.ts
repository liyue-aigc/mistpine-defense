import { describe, expect, it } from "vitest";
import { GAME_HEIGHT, GAME_WIDTH, LEVELS } from "../src/game/data";

describe("campaign levels", () => {
  it("ships four distinct playable maps", () => {
    expect(LEVELS).toHaveLength(4);
    expect(new Set(LEVELS.map((level) => level.id)).size).toBe(LEVELS.length);

    const signatures = LEVELS.map((level) => (
      ["north", "south"].map((routeId) => (
        level.routes[routeId as "north" | "south"].map(({ x, y }) => `${x},${y}`).join("|")
      )).join("::")
    ));
    expect(new Set(signatures).size).toBe(LEVELS.length);
  });

  it("keeps every route, hero, and build site inside the desktop battlefield", () => {
    for (const level of LEVELS) {
      for (const routeId of ["north", "south"] as const) {
        const route = level.routes[routeId];
        expect(route.length).toBeGreaterThanOrEqual(10);
        expect(route[0].x).toBeGreaterThan(GAME_WIDTH);
        expect(route.at(-1)?.x).toBeLessThan(0);
        expect(route.every(({ y }) => y > 50 && y < GAME_HEIGHT - 40)).toBe(true);
      }
      expect(level.heroStart.x).toBeGreaterThan(0);
      expect(level.heroStart.y).toBeGreaterThan(60);
      expect(level.buildSites.length).toBeGreaterThanOrEqual(11);
      expect(level.buildSites.every(({ x, y }) => x > 20 && x < GAME_WIDTH - 20 && y > 60 && y < GAME_HEIGHT - 20)).toBe(true);
      expect(level.bridges.length).toBeGreaterThan(0);
      expect(level.waterways.length).toBeGreaterThan(0);
    }
  });

  it("raises pressure and resources become tighter from stage to stage", () => {
    expect(LEVELS[0].difficulty.startingGold).toBeLessThan(360);
    expect(LEVELS[0].difficulty.startingLives).toBeLessThan(20);
    expect(LEVELS[0].waves[0].groups.reduce((sum, group) => sum + group.count, 0)).toBeGreaterThanOrEqual(14);

    for (let index = 1; index < LEVELS.length; index += 1) {
      const previous = LEVELS[index - 1].difficulty;
      const current = LEVELS[index].difficulty;
      expect(current.healthMultiplier).toBeGreaterThan(previous.healthMultiplier);
      expect(current.attackMultiplier).toBeGreaterThan(previous.attackMultiplier);
      expect(current.startingGold).toBeLessThan(previous.startingGold);
      expect(current.startingLives).toBeLessThan(previous.startingLives);
    }
  });

  it("gives every level a full multi-route wave roster", () => {
    for (const level of LEVELS) {
      expect(level.waves.length).toBeGreaterThanOrEqual(10);
      expect(level.waves.some((wave) => wave.groups.some((group) => group.route === "south"))).toBe(true);
      expect(level.waves.some((wave) => wave.groups.some((group) => group.kind === "brute"))).toBe(true);
      expect(level.waves.some((wave) => wave.groups.some((group) => group.kind === "wing"))).toBe(true);
      expect(level.waves.every((wave) => wave.groups.every((group) => group.count > 0 && group.interval > 0))).toBe(true);
    }
  });
});
