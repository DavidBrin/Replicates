import { createRng, mixSeed } from "./prng.ts";

export type SegmentKind = "hill" | "ramp" | "cliff" | "water" | "bank";
/** One stretch of ground from (x0, y0) to (x1, y1), shaped by its kind. */
export interface Segment { kind: SegmentKind; x0: number; y0: number; x1: number; y1: number }
export interface Firefly { id: number; x: number; y: number }
export interface Dew { id: number; x: number; y: number; width: number }
export interface Land {
  index: number;
  x0: number;
  x1: number;
  /** The top of the long slide that every land ends in: down it, up the ramp and over. */
  slideX: number;
  /** The lip of the final ramp, and the water between it and the next land. */
  lipX: number;
  waterX0: number;
  waterX1: number;
  segments: Segment[];
  fireflies: Firefly[];
  dew: Dew[];
}
export interface Terrain {
  readonly seed: number;
  landAt(x: number): Land;
  land(index: number): Land;
  height(x: number): number;
  slope(x: number): number;
  kindAt(x: number): SegmentKind;
}

export const WATER_Y = 60;
const RAMP_POWER = 1.75;
/** The last crest of every land, and what follows it. */
const SLIDE = { crest: -240, width: 860, trough: 45, rampWidth: 420, rampHeight: 205 };
/** Flat ground behind the start, longer than any screen is wide. */
const RUN_UP = 4000;

function segHeight(s: Segment, x: number): number {
  const t = (x - s.x0) / (s.x1 - s.x0);
  if (s.kind === "ramp") return s.y0 + (s.y1 - s.y0) * Math.pow(Math.max(0, t), RAMP_POWER);
  if (s.kind === "water") return s.y0;
  return s.y0 + (s.y1 - s.y0) * (1 - Math.cos(Math.PI * t)) * 0.5;
}
function segSlope(s: Segment, x: number): number {
  const w = s.x1 - s.x0;
  const t = (x - s.x0) / w;
  if (s.kind === "ramp") return ((s.y1 - s.y0) * RAMP_POWER * Math.pow(Math.max(0, t), RAMP_POWER - 1)) / w;
  if (s.kind === "water") return 0;
  return ((s.y1 - s.y0) * Math.PI * 0.5 * Math.sin(Math.PI * t)) / w;
}

function buildLand(seed: number, index: number, x0: number): Land {
  const rng = createRng(mixSeed(seed, index));
  const segments: Segment[] = [];
  const fireflies: Firefly[] = [];
  const dew: Dew[] = [];
  let x = x0;
  let y = WATER_Y;
  let nextId = index * 1000;
  const add = (kind: SegmentKind, w: number, y1: number): Segment => {
    const s: Segment = { kind, x0: x, y0: y, x1: x + w, y1 };
    segments.push(s);
    x += w; y = y1;
    return s;
  };

  const grow = Math.min(1, index / 5);
  const hills = 9 + Math.min(4, index);
  // The first land opens on a hilltop so that the run starts by going down.
  if (index === 0) { y = -210; add("hill", RUN_UP, -210); } else add("bank", 420, -150);

  for (let i = 0; i < hills; i++) {
    // The first four hills of a run are the same gentle ones every time: they are the lesson.
    const lesson = index === 0 && i < 4;
    const amp = lesson ? 110 + i * 10 : rng.range(105, 165) + grow * rng.range(10, 70) + (i / hills) * 40;
    const down = lesson ? 3.4 * amp : rng.range(1.75, 2.5) * amp;
    const up = lesson ? 3.4 * amp : rng.range(1.75, 2.5) * amp;
    const trough = lesson ? 20 : rng.range(-20, 40);
    const a = add("hill", down, trough);
    if (i > 0 && rng.chance(0.3)) dew.push({ id: nextId++, x: a.x1, y: a.y1, width: 90 });
    const top = trough - amp * (lesson ? 1 : rng.range(0.85, 1.15));
    const b = i === hills - 1 ? add("hill", 560, SLIDE.crest) : add("hill", up, top);
    const roll = rng.next();
    if (roll < 0.42) {
      // A string that hugs the valley: rewards curling through it.
      for (let k = 0; k < 6; k++) {
        const fx = a.x0 + (b.x1 - a.x0) * (0.24 + k * 0.1);
        const s = fx < a.x1 ? a : b;
        fireflies.push({ id: nextId++, x: fx, y: segHeight(s, fx) - 44 });
      }
    } else if (roll < 0.75 && i < hills - 1) {
      // An arc off the crest: rewards letting go.
      for (let k = 0; k < 5; k++) {
        const t = k / 4;
        fireflies.push({ id: nextId++, x: b.x1 + 40 + t * 330, y: b.y1 - 95 - Math.sin(Math.PI * (0.15 + t * 0.7)) * 120 });
      }
    }
  }
  // The leap. The slide is always the same: high and long enough that a pangolin starting it from a
  // standstill can still clear the water, and long enough to come down on from any flight.
  const slideX = x;
  add("hill", SLIDE.width, SLIDE.trough);
  add("ramp", SLIDE.rampWidth, SLIDE.trough - SLIDE.rampHeight);
  const lipX = x, lipY = y;
  add("cliff", 46, WATER_Y);
  const waterX0 = x;
  add("water", 600 + Math.min(6, index) * 60 + rng.range(-30, 30), WATER_Y);
  // A string along the shortest leap that clears: the way over, drawn in lights.
  const slope = (SLIDE.rampHeight * RAMP_POWER) / SLIDE.rampWidth, reach = x + 190 - lipX;
  const bend = (-60 - lipY + slope * reach) / (reach * reach);
  for (let k = 0; k < 7; k++) {
    const d = reach * (0.1 + k * 0.125);
    fireflies.push({ id: nextId++, x: lipX + d, y: lipY - 30 - slope * d + bend * d * d });
  }
  return { index, x0, x1: x, slideX, lipX, waterX0, waterX1: x, segments, fireflies, dew };
}

export function createTerrain(seed: number): Terrain {
  const lands: Land[] = [];
  const ensure = (index: number): Land => {
    while (lands.length <= index) lands.push(buildLand(seed, lands.length, lands.length === 0 ? -RUN_UP : lands[lands.length - 1]!.x1));
    return lands[index]!;
  };
  let lastSeg: Segment | null = null;
  const landAt = (x: number): Land => {
    let i = Math.max(0, lands.length - 1);
    ensure(i);
    while (x >= ensure(i).x1) i++;
    while (i > 0 && x < lands[i]!.x0) i--;
    return lands[i]!;
  };
  const segAt = (x: number): Segment => {
    if (lastSeg && x >= lastSeg.x0 && x < lastSeg.x1) return lastSeg;
    const { segments } = landAt(x);
    let lo = 0, hi = segments.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (x >= segments[m]!.x1) lo = m + 1; else hi = m; }
    return (lastSeg = segments[lo]!);
  };
  return {
    seed, landAt, land: ensure,
    height: (x) => { const s = segAt(x); return x < s.x0 ? s.y0 : segHeight(s, x); },
    slope: (x) => { const s = segAt(x); return x < s.x0 ? 0 : segSlope(s, x); },
    kindAt: (x) => segAt(x).kind,
  };
}
