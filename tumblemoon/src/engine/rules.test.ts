import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createCoach } from "./autopilot.ts";
import { createRng } from "./prng.ts";
import { createRun, dawnCloseness, dawnSpeed, step, tempoAt } from "./step.ts";
import { WATER_Y, type Land, type Terrain } from "./terrain.ts";
import { TUNING as T } from "./tuning.ts";
import type { GameEvent, Mode, RunState } from "./types.ts";

/** An endless straight slope, so a landing's angle can be chosen exactly. Positive slope is downhill. */
function slopeRun() {
  const line = { k: 0, x0: 0, y0: 0 };
  const land: Land = { index: 0, x0: -1e12, x1: 1e12, slideX: 1e12, lipX: 1e12, waterX0: 1e12, waterX1: 1e12, segments: [], fireflies: [], dew: [] };
  const terrain: Terrain = {
    seed: 0, landAt: () => land, land: () => land, kindAt: () => "hill",
    height: (x) => line.y0 + line.k * (x - line.x0), slope: () => line.k,
  };
  const s: RunState = { ...createRun({ mode: "roll", seed: 1 }), terrain };
  return { s, line, land };
}

/** Drops the pangolin onto `slope` this tick, travelling `off` radians away from it. */
function drop({ s, line }: ReturnType<typeof slopeRun>, slope: number, off: number, speed = 600): GameEvent[] {
  Object.assign(line, { k: slope, x0: s.x, y0: s.y });
  const angle = Math.atan(slope) + off;
  Object.assign(s, { grounded: false, airTime: 1, y: s.y - 0.01, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) });
  const out: GameEvent[] = [];
  step(s, false, out);
  return out;
}
const smooth = (w: ReturnType<typeof slopeRun>) => drop(w, 0.5, 0.1);
const landing = (out: GameEvent[]) => out.find((e) => e.type === "land")!;
const offEvents = (out: GameEvent[]) => out.filter((e) => e.type === "moonstruck" && !e.on).length;

describe("landing", () => {
  it("grades smooth, soft and thud", () => {
    const w = slopeRun();
    expect(landing(smooth(w))).toMatchObject({ grade: "smooth", streak: 1 });
    expect(Math.hypot(w.s.vx, w.s.vy)).toBeGreaterThan(600 + T.smoothBoost - 1);
    expect(landing(drop(w, 0, 0.6))).toMatchObject({ grade: "soft", streak: 1 });
    expect(landing(drop(w, -0.6, 1.1))).toMatchObject({ grade: "thud", streak: 0 });
    expect(w.s.stats).toMatchObject({ smooth: 1, thuds: 1, bestStreak: 1 });
  });

  it("does not call flat ground smooth", () => {
    expect(landing(drop(slopeRun(), 0, 0.1))).toMatchObject({ grade: "soft" });
  });

  it("keeps at least half the speed on a thud", () => {
    fc.assert(fc.property(fc.double({ min: 300, max: 1700, noNaN: true }), fc.double({ min: 0.9, max: 1.3, noNaN: true }), (speed, off) => {
      const w = slopeRun();
      drop(w, -1.2, off, speed);
      expect(w.s.stats.thuds).toBe(1);
      expect(Math.hypot(w.s.vx, w.s.vy)).toBeGreaterThanOrEqual(speed * T.thudKeeps * 0.99);
    }));
  });
});

describe("moonstruck", () => {
  const thrice = () => { const w = slopeRun(); smooth(w); smooth(w); return { w, third: smooth(w) }; };

  it("starts on the third smooth landing and ends after its time, with the off event", () => {
    const { w, third } = thrice();
    expect(third).toContainEqual({ type: "moonstruck", on: true });
    expect(w.s.stats.moonstruck).toBe(1);
    w.line.k = 0; w.line.x0 = w.s.x; w.line.y0 = w.s.y; w.s.vy = 0;
    const out: GameEvent[] = []; let ticks = 0;
    while (w.s.moonstruck > 0 && ticks < 2000) { step(w.s, false, out); ticks++; }
    expect(ticks * T.dt).toBeCloseTo(T.moonstruckSeconds, 1);
    expect(offEvents(out)).toBe(1);
    expect(w.s.streak).toBe(0);
  });

  it("is renewed by each smooth landing", () => {
    const { w } = thrice();
    w.s.moonstruck = 1;
    const out = smooth(w);
    expect(w.s.moonstruck).toBeGreaterThan(T.moonstruckSeconds - 0.1);
    expect(out.some((e) => e.type === "moonstruck")).toBe(false);
  });

  it("ends on a thud", () => {
    const { w } = thrice();
    expect(offEvents(drop(w, -0.6, 1.1))).toBe(1);
    expect(w.s.moonstruck).toBe(0);
  });

  it("ends, with the off event, on falling asleep", () => {
    const { w } = thrice();
    Object.assign(w.s, { tick: 10_000, dawnX: w.s.x + 10 });
    const out: GameEvent[] = [];
    step(w.s, false, out);
    expect(out.map((e) => e.type)).toContain("asleep");
    expect(offEvents(out)).toBe(1);
    expect(w.s.moonstruck).toBe(0);
  });

  it("doubles points", () => {
    const worth = (moonstruck: number) => {
      const w = slopeRun();
      w.land.fireflies.push({ id: 1, x: 2, y: w.s.y - T.radius });
      w.s.moonstruck = moonstruck;
      step(w.s, false, []);
      return w.s.points;
    };
    expect(worth(0)).toBe(T.score.firefly);
    expect(worth(5)).toBe(2 * T.score.firefly);
  });
});

/** Slowest the pangolin gets on dry ground across several strolls. */
function slowest(input: (seed: number) => () => boolean): number {
  let min = Infinity;
  for (let seed = 0; seed < 6; seed++) {
    const s = createRun({ mode: "stroll", seed }); const next = input(seed);
    for (let t = 0; t < 8000; t++) {
      step(s, next(), []);
      // A swimmer climbs out slower than that, and picks up within a few steps.
      if (s.grounded && !s.inWater && s.x > s.terrain.landAt(s.x).x0 + 60) min = Math.min(min, Math.hypot(s.vx, s.vy));
    }
  }
  return min;
}

describe("minimum speed", () => {
  it("holds while uncurled", () => {
    expect(slowest(() => () => false)).toBeGreaterThanOrEqual(T.minSpeed - 0.001);
  });

  it("falls to a crawl while curled uphill, but never stops", () => {
    expect(slowest(() => () => true)).toBeGreaterThanOrEqual(T.crawlSpeed - 0.001);
  });
});

describe("water and the leap", () => {
  const launch = (seed: number, back: number, up: number, vx: number, vy: number, hold: boolean) => {
    const s = createRun({ mode: "stroll", seed });
    const land = s.terrain.land(0);
    const x = land.lipX - back;
    Object.assign(s, { x, prevX: x, y: s.terrain.height(x) - up, vx, vy, grounded: false, airTime: 0 });
    const out: GameEvent[] = [];
    while (!s.grounded && s.tick < 3000) step(s, hold, out);
    return { s, land, out };
  };

  it("awards a leap for passing the lip and landing beyond the water", () => {
    const { s, land, out } = launch(3, 20, 300, 1500, -300, false);
    expect(s.x).toBeGreaterThan(land.waterX1);
    expect(out.some((e) => e.type === "leap")).toBe(true);
    expect(s.stats.leaps).toBe(1);
  });

  it("gives a splash and no leap for falling short", () => {
    const { s, out } = launch(3, 20, 100, 200, 0, false);
    expect(s.inWater).toBe(true);
    expect(out.map((e) => e.type)).toContain("splash");
    expect(s.stats).toMatchObject({ leaps: 0, splashes: 1 });
  });

  it("awards it for exactly the flights that clear", () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 50 }), fc.integer({ min: 1, max: 500 }), fc.integer({ min: 60, max: 500 }),
      fc.integer({ min: 100, max: 1750 }), fc.integer({ min: -900, max: 100 }), fc.boolean(),
      (seed, back, up, vx, vy, hold) => {
        const { s, land } = launch(seed, back, up, vx, vy, hold);
        expect(s.stats.leaps).toBe(s.x > land.waterX1 ? 1 : 0);
      }), { numRuns: 150 });
  });

  /** Over the lip at `vx`, then no more pressing, until it is wet or across. */
  const offTheLip = (mode: Mode, vx: number, index = 0) => {
    const s = createRun({ mode, seed: 3 }); const { lipX } = s.terrain.land(index); const out: GameEvent[] = [];
    const x = lipX - 1;
    Object.assign(s, { x, prevX: x, y: s.terrain.height(x) - 1, vx, vy: -vx * 0.5, landIndex: index, grounded: false, airTime: 0 });
    while (!s.inWater && s.landIndex === index && s.tick < 3000) step(s, false, out);
    return { s, out };
  };

  it("ends the run for whoever meets the water without speed from the ramp", () => {
    for (const vx of [60, 170, 300, T.water.skipSpeed - 40]) {
      const { s, out } = offTheLip("roll", vx);
      expect(s).toMatchObject({ phase: "asleep", ending: "water", inWater: true });
      expect(out).toContainEqual({ type: "asleep", by: "water" });
      expect(dawnCloseness(s)).toBeLessThan(1);
    }
  });

  it("counts every fast take-off as a leap, wherever in a tick it passes the lip", () => {
    for (const hold of [false, true]) for (let k = 0; k < 400; k++) {
      const s = createRun({ mode: "roll", seed: 3 }); const { lipX } = s.terrain.land(3);
      const x = lipX - 12 + k * 0.02, slope = s.terrain.slope(x), c = 1 / Math.hypot(1, slope), v = 980;
      Object.assign(s, { x, prevX: x, y: s.terrain.height(x), vx: v * c, vy: v * slope * c, landIndex: 3 });
      while (s.x < lipX + 10) step(s, hold, []);
      expect(s, `from ${x - lipX}, hold ${hold}`).toMatchObject({ grounded: false, leapFrom: 3 });
      expect(s.vy).toBeLessThan(-400);
    }
  });

  it("does not count speed picked up down the cliff", () => {
    for (let seed = 0; seed < 10; seed++) {
      const s = createRun({ mode: "roll", seed }); const x = s.terrain.land(0).lipX - 6;
      Object.assign(s, { x, prevX: x, y: s.terrain.height(x), vx: 60, vy: 0 });
      while (!s.inWater && s.tick < 2000) step(s, seed % 2 === 0, []);
      expect(s.ending).toBe("water");
    }
  });

  it("lets a fast leap that falls short skip on, but takes most of its speed", () => {
    const { s } = offTheLip("roll", 560, 6);
    expect(s).toMatchObject({ phase: "rolling", ending: null, inWater: true });
    expect(s.vx).toBeLessThan(560 * T.water.keeps + 1);
    for (let i = 0; i < 240 && s.inWater; i++) { s.dawnX = -1e9; step(s, true, []); }
    expect(s.vx).toBeLessThan(T.water.paddle * 1.25);
  });

  it("only wets a stroller", () => {
    const { s, out } = offTheLip("stroll", 170);
    expect(s).toMatchObject({ phase: "rolling", ending: null, inWater: true });
    expect(out.some((e) => e.type === "asleep")).toBe(false);
  });
});

describe("dawn", () => {
  it("gains speed for ever, past anything a pangolin can do, and does not wait for a swimmer", () => {
    expect(dawnSpeed(60)).toBeGreaterThan(dawnSpeed(0));
    expect(dawnSpeed(300)).toBeGreaterThan(T.maxSpeed);
    const s = createRun({ mode: "roll", seed: 2 }); const at = s.terrain.land(0).waterX0 + 100;
    Object.assign(s, { x: at, y: WATER_Y, vx: T.water.paddle, vy: 0, inWater: true, tick: 2000, dawnX: at - 1000 });
    step(s, false, []);
    expect((s.dawnX - (at - 1000)) / (T.dt * s.tempo)).toBeCloseTo(dawnSpeed(s.dawnClock), 3);
  });

  it("is pushed back, and slowed, by a flight above the clouds, once a flight", () => {
    const s = createRun({ mode: "roll", seed: 2 }); const out: GameEvent[] = [];
    Object.assign(s, { x: 3000, prevX: 3000, y: T.cloudLine + 2, vx: 900, vy: -500, grounded: false, tick: 4000, dawnX: 2000, dawnClock: 30 });
    step(s, false, out);
    expect(out.map((e) => e.type)).toContain("cloud");
    expect(s.dawnX).toBeCloseTo(2000 - T.dawn.cloudPush + dawnSpeed(s.dawnClock) * T.dt * s.tempo * T.dawn.aboveClouds, 3);
    expect(s.dawnClock).toBeCloseTo(30 - T.dawn.cloudSeconds + T.dt, 6);
    out.length = 0; for (let i = 0; i < 40; i++) step(s, false, out);
    expect(out.some((e) => e.type === "cloud")).toBe(false);
  });

  it("never puts the pangolin to sleep in the air, only once it is down and slower than dawn", () => {
    const caught = (vx: number) => {
      const s = createRun({ mode: "roll", seed: 2 });
      Object.assign(s, { x: 500, prevX: 500, y: -400, vx, vy: 0, grounded: false, tick: 6000, dawnX: 499, dawnClock: 45 });
      while (!s.grounded) { step(s, false, []); if (!s.grounded) { expect(s.phase).toBe("rolling"); expect(s.dawnX).toBeLessThanOrEqual(s.x); } }
      for (let i = 0; i < 3; i++) step(s, false, []);
      return s;
    };
    expect(caught(200)).toMatchObject({ phase: "asleep", ending: "dawn", grounded: true });
    expect(caught(1500).phase).toBe("rolling");
  });

  it("is as close as can be once asleep, and never arrives on a stroll", () => {
    const roll = createRun({ mode: "roll", seed: 4 });
    while (roll.phase === "rolling" && roll.tick < 72_000) step(roll, false, []);
    expect(roll.phase).toBe("asleep");
    expect(roll.ending).toBe("dawn");
    expect(dawnCloseness(roll)).toBe(1);

    const stroll = createRun({ mode: "stroll", seed: 4 });
    const out: GameEvent[] = [];
    for (let t = 0; t < 72_000; t++) step(stroll, t % 240 < 60, out);
    expect(stroll.phase).toBe("rolling");
    expect(out.some((e) => e.type === "asleep")).toBe(false);
    expect(dawnCloseness(stroll)).toBe(0);
  });
});

describe("tempo", () => {
  it("climbs through a run to its limit, and never on a stroll", () => {
    expect(tempoAt(0, "roll")).toBe(1);
    expect(tempoAt(60, "tonight")).toBeGreaterThan(1.3);
    expect(tempoAt(10_000, "roll")).toBe(T.tempo.most);
    expect(tempoAt(10_000, "stroll")).toBe(1);
  });
});

describe("coach", () => {
  it("never changes its word within a quarter second", () => {
    for (let seed = 0; seed < 8; seed++) {
      const s = createRun({ mode: "stroll", seed }); const coach = createCoach();
      let word = false, changed = -Infinity, changes = 0;
      for (let t = 0; t < 6000; t++) {
        const next = coach(s);
        if (next !== word) {
          expect((s.tick - changed) * T.dt).toBeGreaterThanOrEqual(0.25);
          word = next; changed = s.tick; changes++;
        }
        step(s, next, []);
      }
      expect(changes).toBeGreaterThan(10);
    }
  });
});

describe("any input", () => {
  it("never produces NaN", () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), fc.double({ min: 0.005, max: 0.3, noNaN: true }), (seed, inputSeed, flip) => {
      const s = createRun({ mode: "roll", seed }); const rng = createRng(inputSeed); let hold = false;
      for (let t = 0; t < 3000; t++) {
        if (rng.chance(flip)) hold = !hold;
        step(s, hold, []);
        const sum = s.x + s.y + s.vx + s.vy + s.dawnX + s.points + s.curl + s.moonstruck;
        if (!Number.isFinite(sum)) expect.fail(`not finite at tick ${s.tick}`);
      }
      expect(s.y).toBeLessThanOrEqual(WATER_Y + 1e-6);
    }), { numRuns: 40 });
  });
});
