import { describe, expect, it } from "vitest";
import { WAVES } from "../src/game/data";
import { mitigateDamage, PolyRoute } from "../src/game/route";

describe("PolyRoute", () => {
  it("samples a multi-segment route by travelled distance", () => {
    const route = new PolyRoute([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]);
    expect(route.length).toBe(200);
    expect(route.pointAt(50)).toEqual({ x: 50, y: 0 });
    expect(route.pointAt(150)).toEqual({ x: 100, y: 50 });
    expect(route.pointAt(999)).toEqual({ x: 100, y: 100 });
  });

  it("finds a nearby sampled rally point", () => {
    const route = new PolyRoute([{ x: 0, y: 0 }, { x: 200, y: 0 }]);
    const nearest = route.nearestPoint({ x: 96, y: 20 }, 4);
    expect(nearest.x).toBe(96);
    expect(nearest.y).toBe(0);
    expect(nearest.offset).toBe(20);
  });
});

describe("combat data", () => {
  it("caps mitigation so every hit still deals damage", () => {
    expect(mitigateDamage(100, .55)).toBeCloseTo(45);
    expect(mitigateDamage(100, 5)).toBeCloseTo(10);
    expect(mitigateDamage(.1, 0)).toBe(1);
  });

  it("contains the approved ten-wave vertical slice", () => {
    expect(WAVES).toHaveLength(10);
    expect(WAVES[5].groups.some((group) => group.route === "south")).toBe(true);
    expect(WAVES[9].groups.some((group) => group.kind === "brute")).toBe(true);
  });
});
