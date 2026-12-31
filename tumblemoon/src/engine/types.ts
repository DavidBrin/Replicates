import type { Terrain } from "./terrain.ts";
export type Mode = "roll" | "tonight" | "stroll";
export type Phase = "rolling" | "asleep";
/** What ended a run: dawn caught up, or the pangolin met the water without the speed to skip. */
export type Ending = "dawn" | "water";
export type LandingGrade = "smooth" | "soft" | "thud";

export type GameEvent =
  | { type: "curl" }
  | { type: "uncurl" }
  | { type: "launch"; speed: number }
  | { type: "land"; grade: LandingGrade; speed: number; impact: number; streak: number; points: number; x: number; y: number }
  | { type: "firefly"; id: number; x: number; y: number; chain: number; points: number }
  | { type: "dew"; id: number; x: number; y: number }
  | { type: "cloud"; points: number }
  | { type: "splash"; speed: number; x: number; y: number }
  | { type: "leap"; points: number }
  | { type: "newLand"; index: number; points: number }
  | { type: "moonstruck"; on: boolean }
  | { type: "asleep"; by: Ending };

export interface RunStats {
  metres: number; fireflies: number; smooth: number; bestStreak: number; moonstruck: number; clouds: number;
  leaps: number; splashes: number; lands: number; topSpeed: number; longestAir: number; dew: number; thuds: number; seconds: number;
}

/** One run. `step` mutates it in place; `prevX`/`prevY` are last tick's position, for interpolation. */
export interface RunState {
  readonly mode: Mode; readonly seed: number; multiplier: number; readonly terrain: Terrain;
  tick: number; phase: Phase; phaseTicks: number; ending: Ending | null;
  x: number; y: number; prevX: number; prevY: number; vx: number; vy: number;
  grounded: boolean; inWater: boolean; holding: boolean;
  /** 0 stretched out, 1 a ball; eased, for drawing. */
  curl: number;
  airTime: number; airTop: number; cloudTouched: boolean; 
  /** How fast the world runs against the clock: 1 at the start, more as the run goes on. */
  tempo: number;
  /** The land whose ramp this flight left from, or -1. */
  leapFrom: number;
  streak: number; moonstruck: number;
  landIndex: number;
  /** Dawn's front, in world x. It can draw level with a pangolin in the air, but only ends a run on the ground. */
  dawnX: number;
  /** Seconds that count toward dawn's speed: run time, less what the clouds took off. */
  dawnClock: number;
  taken: Set<number>; chain: number; chainTicks: number;
  points: number; stats: RunStats;
}
