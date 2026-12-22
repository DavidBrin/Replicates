import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { HALF_TILE, UNITS_PER_TILE } from "@/engine";

import { renderFrame, setCanvasFactory, SCREEN_H, SCREEN_W, type FrameView, type Scene, type Transition } from "./index";
import { LAYER_W, paintMazeLayer } from "./mazeLayer";
import { ABYSS, DOOR, WALLS, fadeHex, onLattice } from "./palette";
import { lerpPoint } from "./play";
import { RasterContext, noCanvasFactory, rasterFactory } from "./testing/rasterContext";
import { busyState, sampleMaze, samplePlayView, sampleScenes, sampleState } from "./testing/samples";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

function draw(frame: FrameView): RasterContext {
  const ctx = new RasterContext(SCREEN_W, SCREEN_H);
  renderFrame(ctx.asContext(), frame);
  return ctx;
}

const ALL_KINDS: Scene["kind"][] = ["title", "play", "zoneCard", "story", "guide", "options", "nameEntry", "highScores"];

describe("renderFrame (SPEC §11 Render)", () => {
  beforeAll(() => setCanvasFactory(rasterFactory));
  afterAll(() => setCanvasFactory(null));

  const samples = sampleScenes();

  it("has a sample of every scene kind", () => {
    expect(new Set(samples.map((s) => s.frame.scene.kind))).toEqual(new Set(ALL_KINDS));
  });

  it.each(samples.map((s) => [s.name, s.frame] as const))(
    "draws %s over the whole screen, on the lattice, without mutating its view",
    (_, frame) => {
      const ctx = draw(deepFreeze(frame));
      expect(ctx.calls.length).toBeGreaterThan(10);
      const off = new Set<string>();
      for (const p of ctx.pixels) {
        expect(p).not.toBeNull();
        if (p && !onLattice(p)) off.add(p);
      }
      expect([...off]).toEqual([]);
    },
  );

  it("draws every scene with no canvas at all (runs fall back to fillRect)", () => {
    setCanvasFactory(noCanvasFactory);
    try {
      for (const { frame } of samples) {
        const ctx = draw(frame);
        expect(ctx.calls.every((c) => c !== "drawImage")).toBe(true);
      }
    } finally {
      setCanvasFactory(rasterFactory);
    }
  });

  it("produces the same pixels with and without an offscreen canvas", () => {
    const frame = samples.find((s) => s.name === "play-busy")?.frame as FrameView;
    const a = draw(frame);
    setCanvasFactory(noCanvasFactory);
    const b = draw(frame);
    setCanvasFactory(rasterFactory);
    expect(b.pixels).toEqual(a.pixels);
  });

  describe("transitions (SPEC §8.6, §8.7)", () => {
    const base = samples[0]?.frame as FrameView;
    const kinds: Transition["kind"][] = ["wipe", "bubbles", "flash"];

    it.each(kinds)("%s covers the screen fully at its midpoint and not at all at its ends", (kind) => {
      const plain = draw(base);
      const mid = draw({ ...base, transition: { kind, t: 0.5 } });
      const end = draw({ ...base, transition: { kind, t: 1 } });
      expect(new Set(mid.pixels).size).toBe(1);
      expect(end.pixels).toEqual(plain.pixels);
      for (const t of [0.1, 0.3, 0.7, 0.9]) {
        const mid2 = draw({ ...base, transition: { kind, t } });
        expect(mid2.pixels.every((p) => p && onLattice(p))).toBe(true);
      }
    });

    it("turns every transition into a fade to the abyss when effects are reduced", () => {
      for (const kind of kinds) {
        const ctx = draw({ ...base, transition: { kind, t: 0.5 }, reduceEffects: true });
        expect(new Set(ctx.pixels)).toEqual(new Set(["#081842"]));
      }
    });

    it("fades the reduced-effects transition through the palette, not a screen-door dither", () => {
      const plain = draw(base);
      const quarter = draw({ ...base, transition: { kind: "wipe", t: 0.25 }, reduceEffects: true });
      // t = 0.25 is half covered: every pixel is its own colour two steps toward the abyss.
      for (const [x, y] of [
        [10, 10],
        [108, 136],
        [200, 260],
      ] as const) {
        const before = plain.getPixel(x, y) as string;
        expect(quarter.getPixel(x, y), `${x},${y}`).toBe(fadeHex(before, ABYSS, 2));
      }
    });
  });

  describe("the play field", () => {
    const maze = sampleMaze();

    it("flashes the walls white at a level clear, and steps only once when reduced", () => {
      const cleared = (phaseTicks: number, reduceEffects: boolean) => {
        const state = sampleState(maze, { phase: "cleared", phaseTicks });
        return draw({ scene: { kind: "play", view: { ...samplePlayView(maze, state), reduceEffects }, overlay: null }, transition: null });
      };
      const wallPixel = (ctx: RasterContext) => ctx.getPixel(2, 16 + 2 * 8 + 4);
      expect(Object.values(WALLS.shallows)).toContain(wallPixel(cleared(200, false)));
      expect(wallPixel(cleared(0, false))).not.toBe(wallPixel(cleared(15, false)));
      expect(wallPixel(cleared(0, true))).toBe(wallPixel(cleared(15, true)));
    });

    it("draws actors between ticks, but never across a tunnel wrap", () => {
      expect(lerpPoint({ x: 0, y: 0 }, { x: 60, y: 0 }, 0.5)).toEqual({ x: 30, y: 0 });
      expect(lerpPoint({ x: 26 * UNITS_PER_TILE + HALF_TILE, y: 0 }, { x: 30, y: 0 }, 0.5)).toEqual({ x: 30, y: 0 });
    });

    it("hides the sharks while the cat faints", () => {
      const state = busyState(maze);
      const shown = draw({ scene: { kind: "play", view: samplePlayView(maze, state), overlay: null }, transition: null });
      const hidden = draw({
        scene: { kind: "play", view: samplePlayView(maze, { ...state, phase: "fainting", phaseTicks: 10 }), overlay: null },
        transition: null,
      });
      expect(hidden.pixels).not.toEqual(shown.pixels);
    });
  });
});

describe("the maze layer (SPEC §8.3)", () => {
  const maze = sampleMaze();
  const layer = paintMazeLayer(maze, "shallows", { phase: 0, flash: 0 });
  const wall = new Set(Object.values(WALLS.shallows));
  const isWall = (x: number, y: number) => wall.has(layer.data[y * LAYER_W + x] ?? "");

  function waterRun(x0: number, y0: number, dx: number, dy: number): number {
    // Walk back to the wall, then count water to the next wall.
    let x = x0;
    let y = y0;
    while (!isWall(x - dx, y - dy)) {
      x -= dx;
      y -= dy;
    }
    let n = 0;
    while (!isWall(x, y)) {
      n++;
      x += dx;
      y += dy;
    }
    return n;
  }

  it("insets the walls 2 px so a one-tile lane reads 12 px wide", () => {
    // Row 5 is a corridor between wall rows 4 and 6; column 1 between wall columns 0 and 2.
    expect(waterRun(3 * 8 + 4, 5 * 8 + 4, 0, 1)).toBe(12);
    expect(waterRun(1 * 8 + 4, 3 * 8 + 4, 1, 0)).toBe(12);
  });

  it("outlines every wall in the zone's darkest colour", () => {
    // The first wall pixel met walking down into the top border is the outline.
    let y = 16;
    while (!isWall(4 * 8 + 4, y)) y--;
    expect(layer.data[y * LAYER_W + 4 * 8 + 4]).toBe(WALLS.shallows.dark);
  });

  it("puts the den door's 2-px teal bar on the door tile", () => {
    const door = maze.door;
    expect(layer.data[(door.y * 8 + 3) * LAYER_W + door.x * 8 + 4]).toBe(DOOR);
    expect(layer.data[(door.y * 8 + 4) * LAYER_W + door.x * 8 + 4]).toBe(DOOR);
  });

  it("paints a different wall set per zone", () => {
    for (const zone of ["kelp", "wreck", "trench"] as const) {
      const other = paintMazeLayer(sampleMaze(zone), zone, { phase: 0, flash: 0 });
      const colours = new Set(other.data);
      for (const c of Object.values(WALLS[zone])) expect(colours.has(c), `${zone} ${c}`).toBe(true);
    }
  });

  it("animates the water by shifting it, never the walls", () => {
    const shifted = paintMazeLayer(maze, "shallows", { phase: 2, flash: 0 });
    let changed = 0;
    layer.data.forEach((c, i) => {
      if (c !== shifted.data[i]) {
        changed++;
        expect(wall.has(c ?? "")).toBe(false);
      }
    });
    expect(changed).toBeGreaterThan(0);
  });
});
