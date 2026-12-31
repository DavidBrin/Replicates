import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRun } from "../../engine/step.ts";
import { createTerrain } from "../../engine/terrain.ts";
import type { FrameView, Painting } from "../types.ts";
import { moonPlace } from "./backdrop.ts";
import { bakeChunk, chunksIn, darkEdge } from "./ground.ts";
import { createWorld } from "./index.ts";
import { poly, ribbon, twiceArea, type Point } from "./knife.ts";
import { litShape } from "./moon.ts";

/** jsdom has no Path2D: this one writes down what it is told. */
class PathLog {
  points: Point[] = []; loops: Point[][] = [];
  moveTo(x: number, y: number) { this.loops.push([[x, y]]); this.points.push([x, y]); }
  lineTo(x: number, y: number) { this.loops.at(-1)!.push([x, y]); this.points.push([x, y]); }
  closePath() { /* nothing to note */ }
}
const log = (p: Path2D): PathLog => p as unknown as PathLog;

beforeEach(() => { vi.stubGlobal("Path2D", PathLog); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("the moon", () => {
  it.each([0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9])("shows the right share of its face at phase %f", (phase) => {
    const share = Math.abs(twiceArea(litShape(phase, 200))) / 2 / Math.PI;
    expect(share).toBeCloseTo((1 - Math.cos(2 * Math.PI * phase)) / 2, 2);
  });
  it("waxes from the right and wanes to the left", () => {
    const middle = (phase: number) => { const s = litShape(phase); return s.reduce((sum, [x]) => sum + x, 0) / s.length; };
    expect(middle(0.2)).toBeGreaterThan(0.1); expect(middle(0.8)).toBeLessThan(-0.1);
  });
  it.each([[1440, 900], [390, 844], [844, 390], [2560, 1080]])("fits on a %i by %i screen, clear of the label", (w, h) => {
    const { x, y, r } = moonPlace(w, h);
    expect(x + r).toBeLessThan(w); expect(y - r).toBeGreaterThan(0); expect(x - r).toBeGreaterThan(w * 0.5);
  });
});

describe("the knife", () => {
  it("winds shapes and strokes the same way, so that overlaps never cancel", () => {
    const square: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const a = new Path2D(), b = new Path2D(), c = new Path2D();
    poly(a, square); poly(b, [...square].reverse()); ribbon(c, [[0, 0], [5, 1], [10, 0]], 4, () => 1);
    const signs = [a, b, c].map((p) => Math.sign(twiceArea(log(p).loops[0]!)));
    expect(new Set(signs).size).toBe(1);
  });
});

describe("the ground", () => {
  it("cuts the same stretch the same way every time, whatever was cut before it", () => {
    const one = createTerrain(77), two = createTerrain(77);
    for (let i = 0; i < 4; i++) bakeChunk(two, two.land(1), i, i);
    expect(bakeChunk(one, one.land(1), 5, 5)).toEqual(bakeChunk(two, two.land(1), 5, 5));
  });
  it("leaves no gap and no step between neighbours, and stays on the true ground", () => {
    const t = createTerrain(5);
    for (const index of [0, 1, 2]) {
      const land = t.land(index); let end = land.x0; let y: number | null = null;
      for (let i = 0; i < chunksIn(land); i++) {
        const c = bakeChunk(t, land, i, i); const edge = log(c.edge).points;
        expect(c.x0).toBeCloseTo(end, 6); if (y !== null) expect(edge[0]![1]).toBeCloseTo(y, 6);
        for (const [x, ey] of edge) expect(Math.abs(ey - t.height(x))).toBeLessThan(1.5);
        end = c.x1; y = edge.at(-1)![1];
      }
      expect(end).toBeCloseTo(land.waterX0, 6);
    }
  });
  it("keeps every gouge and the dark clear of the top 26 units", () => {
    const t = createTerrain(9), land = t.land(2);
    for (let i = 0; i < chunksIn(land); i++) {
      for (const g of bakeChunk(t, land, i, i).gouges) for (const [x, y] of log(g).points) if (x < land.lipX - 30) expect(y - t.height(x)).toBeGreaterThan(18);
    }
    for (let x = land.x0; x < land.waterX0; x += 30) expect(darkEdge(t, land, x) - t.height(x)).toBeGreaterThanOrEqual(70);
  });
});

describe("the cache", () => {
  it("stays small on a long run and starts again for a new one", () => {
    const world = createWorld(); const ctx = new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as CanvasRenderingContext2D;
    const look = (run: ReturnType<typeof createRun>, x: number) => {
      const view = { run, time: 0, reducedMotion: false, moonPhase: 0.5 } as unknown as FrameView;
      world.drawGround({ ctx, width: 1440, height: 900, dpr: 1, camera: { x, y: 0, zoom: 0.8 }, toWorld() {}, toScreen() {}, view, bodyX: x, bodyY: 0, left: x - 900, right: x + 900, top: -600, bottom: 560 } satisfies Painting, null);
    };
    const run = createRun({ mode: "roll", seed: 3 }); let most = 0;
    for (let x = 0; x < 60_000; x += 60) { look(run, x); most = Math.max(most, world.cached); }
    expect(most).toBeLessThan(16);
    look(createRun({ mode: "roll", seed: 4 }), 0);
    expect(world.cached).toBeLessThan(9);
  });
});
