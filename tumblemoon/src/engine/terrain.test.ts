import { describe, expect, it } from "vitest";
import { createTerrain } from "./terrain.ts";

const seeds = Array.from({ length: 25 }, (_, i) => i * 7919 + 1);

describe("terrain", () => {
  it("is continuous, with finite slopes", () => {
    for (const seed of seeds) {
      const t = createTerrain(seed);
      for (let i = 0; i < 6; i++) {
        const land = t.land(i);
        if (i > 0) expect(land.x0).toBe(t.land(i - 1).x1);
        land.segments.forEach((s, j) => {
          const prev = land.segments[j - 1] ?? (i > 0 ? t.land(i - 1).segments.at(-1)! : null);
          if (prev) {
            expect(s.x0).toBe(prev.x1);
            expect(t.height(s.x0 - 1e-6)).toBeCloseTo(t.height(s.x0), 2);
          }
          for (let k = 0; k <= 10; k++) {
            const x = s.x0 + ((s.x1 - s.x0) * k) / 10;
            expect(Number.isFinite(t.height(x)) && Number.isFinite(t.slope(x))).toBe(true);
          }
        });
      }
    }
  });

  const lesson = (seed: number) => createTerrain(seed).land(0).segments.slice(1, 9);

  it("opens every seed with four hills of the same widths", () => {
    const widths = (seed: number) => lesson(seed).map((s) => [s.kind, s.x1 - s.x0]);
    for (const seed of seeds) expect(widths(seed)).toEqual(widths(seeds[0]!));
  });

  it("opens every seed with the same four hills", () => {
    for (const seed of seeds) expect(lesson(seed)).toEqual(lesson(seeds[0]!));
  });
});
