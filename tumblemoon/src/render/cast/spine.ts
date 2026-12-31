import type { Figure } from "./figure.ts";

/** Samples along the back, from the nape to the tip of the tail. The middle one is the root of the tail. */
export const SAMPLES = 45;
export const TAIL_ROOT = 0.5;
/** Outer radius of the ball before scales and outline, which bring it to the engine's 22. */
const BALL = 19.4;
/** The ground, measured from the ball's centre. */
export const FLOOR = 22;

/**
 * The animal is built on the line of its BACK, not its middle: the back is what the scales sit
 * on and what becomes the rim of the ball. Each pose is a list of headings along that line
 * (degrees, 0 pointing back toward the tail, 90 down), so blending headings truly bends it.
 */
const POSES = {
  walk: [-46, -27, -8, 13, 32, 28, 14, 0, -14],
  air: [-24, -13, -4, 5, 12, 9, 3, -3, -8],
  swim: [-34, -20, -5, 12, 20, 2, -26, -50, -66],
  sleep: [-50, -34, -6, 34, 84, 138, 176, 192, 222],
} as const;
type PoseName = keyof typeof POSES;

const catmull = (k: readonly number[], q: number): number => {
  const t = q * (k.length - 1), i = Math.min(k.length - 2, Math.floor(t)), f = t - i;
  const a = k[Math.max(0, i - 1)]!, b = k[i]!, c = k[i + 1]!, d = k[Math.min(k.length - 1, i + 2)]!;
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
};
const table = (keys: readonly number[], scale = 1): Float64Array => Float64Array.from({ length: SAMPLES }, (_, i) => catmull(keys, i / (SAMPLES - 1)) * scale);

const RAD = Math.PI / 180;
const HEADINGS: Record<PoseName, Float64Array> = { walk: table(POSES.walk, RAD), air: table(POSES.air, RAD), swim: table(POSES.swim, RAD), sleep: table(POSES.sleep, RAD) };
/** Depth from back to belly, stretched out and rolled up. */
const DEPTH_OPEN = table([12.5, 17, 20.5, 21, 17, 15, 13.4, 10.5, 4.5]);
const DEPTH_SLEEP = table([13, 20, 25, 25, 19, 14.5, 12.5, 10, 4.5]);
const DEPTH_SWIM = table([13, 19, 25, 25, 18, 14, 12.5, 10, 4.5]);
const DEPTH_BALL = table([8, 10.5, 11.8, 12, 12, 11.6, 11, 9.4, 4]);
/** A knife never cuts a perfect curve. Fixed, so the outline does not crawl. */
const WOBBLE = Float64Array.from({ length: SAMPLES }, (_, i) => Math.sin(i * 2.4) * 0.22 + Math.sin(i * 5.3 + 1) * 0.16);

const BACK_OPEN = 52, TAIL_OPEN = 60, BACK_BALL = 62, TAIL_BALL = 72;
/** Where along the line the ball's top is: the top of the back. */
const CROWN = 0.24;

const TUCK_ANGLE = 2.25, TUCK_BACK = 11.4;

export interface Spine {
  /** The back line, and the unit normal from back to belly. */
  x: Float64Array; y: Float64Array; nx: Float64Array; ny: Float64Array; depth: Float64Array;
  /** The neck: where the head joins, and which way it looks. */
  neckX: number; neckY: number; neckAngle: number;
}
export const createSpine = (): Spine => ({
  x: new Float64Array(SAMPLES), y: new Float64Array(SAMPLES), nx: new Float64Array(SAMPLES), ny: new Float64Array(SAMPLES), depth: new Float64Array(SAMPLES),
  neckX: 0, neckY: 0, neckAngle: 0,
});

/** Bends the spine into the figure's pose. Local space: origin at the ball's centre, facing right, upright. */
export function bendSpine(s: Spine, f: Figure): void {
  const c = f.curl, n = SAMPLES, half = (n - 1) / 2;
  const swim = f.swim * (1 - f.sleep), air = f.air * (1 - f.swim) * (1 - f.sleep);
  const walk = Math.max(0, 1 - swim - air - f.sleep);
  // Halfway through, the tail sweeps past on the near side, so it looks shorter.
  const swing = 1 - 0.42 * Math.sin(Math.PI * Math.min(1, Math.max(0, c))) * (1 - f.sleep);
  const back = (BACK_OPEN + (BACK_BALL - BACK_OPEN) * Math.max(c, f.sleep)) / half;
  const tail = ((TAIL_OPEN + (TAIL_BALL - TAIL_OPEN) * Math.max(c, f.sleep * 0.9)) / half) * swing;
  const { walk: hw, air: ha, swim: hs, sleep: hz } = HEADINGS;
  const bob = f.stride * walk * Math.sin(f.step * 2) * 0.03;
  let x = 0, y = 0, arc = -(CROWN * (n - 1)) * (BACK_BALL / half) / BALL, crownX = 0, crownY = 0;
  const crown = Math.round(CROWN * (n - 1));
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1), inTail = Math.max(0, q - TAIL_ROOT) * 2;
    const step = q < TAIL_ROOT ? back : tail;
    const open = hw[i]! * walk + ha[i]! * air + hs[i]! * swim + hz[i]! * f.sleep
      + inTail * (f.wag * (0.5 + inTail) + f.stride * walk * Math.sin(f.step - inTail * 2.6) * 0.09 + (air + swim) * Math.sin(f.step * 0.55 - inTail * 3) * 0.13)
      + bob;
    const a = open + (arc - open) * c;
    const sin = Math.sin(a), cos = Math.cos(a);
    s.x[i] = x; s.y[i] = y; s.nx[i] = sin; s.ny[i] = cos;
    const fat = 1 + f.breath * 0.06 * (1 - inTail);
    const unrolled = DEPTH_OPEN[i]! + (DEPTH_SLEEP[i]! - DEPTH_OPEN[i]!) * f.sleep + (DEPTH_SWIM[i]! - DEPTH_OPEN[i]!) * swim;
    s.depth[i] = (unrolled + (DEPTH_BALL[i]! - unrolled) * c) * fat + WOBBLE[i]!;
    if (i === crown) { crownX = x; crownY = y; }
    x -= cos * step; y += sin * step;
    arc += (q < TAIL_ROOT ? BACK_BALL : TAIL_BALL) / half / (BALL + inTail * 1.6);
  }
  // Pin the top of the back: that is the point that stays put while the rest wraps round.
  const openTop = -10.5 * walk - 11 * air - 7 * swim - 9.5 * f.sleep - f.breath * 0.7;
  const px = (6 * walk + 4 * air + 5 * swim + 3 * f.sleep) * (1 - c) - crownX, py = openTop + (-BALL - openTop) * c - crownY;
  const lie = (1 - c) * walk;
  for (let i = 0; i < n; i++) {
    const X = s.x[i]! + px; s.x[i] = X;
    s.y[i] = s.y[i]! + py + lie * X * X * (X > 0 ? f.bendFront : f.bendBack);
  }
  // The head leads off the neck, looking forward; in the ball it is tucked into the middle, where it can still be seen.
  const d0 = s.depth[0]!;
  const nx = s.x[0]! + s.nx[0]! * d0 * 0.52, ny = s.y[0]! + s.ny[0]! * d0 * 0.52;
  const rel = -0.42 * walk - 0.34 * air - 0.12 * swim - 0.62 * f.sleep - f.yawn * 0.5 + c * 0.9;
  const open = Math.atan2(-s.nx[0]!, s.ny[0]!) + rel;
  const late = Math.max(0, (c - 0.62) / 0.38), tucked = late * late * (3 - 2 * late);
  s.neckAngle = open + (TUCK_ANGLE - open) * tucked;
  s.neckX = nx + (-Math.cos(TUCK_ANGLE) * TUCK_BACK - nx) * tucked; s.neckY = ny + (-Math.sin(TUCK_ANGLE) * TUCK_BACK - ny) * tucked;
}

/** A point on the flank: `q` along the back (0 nape, 1 tail tip), `v` from back (0) to belly (1). Writes to `out`. */
export function flank(s: Spine, q: number, v: number, out: { x: number; y: number }): void {
  const t = Math.min(1, Math.max(0, q)) * (SAMPLES - 1), i = Math.min(SAMPLES - 2, Math.floor(t)), f = t - i, j = i + 1;
  const d = (s.depth[i]! + (s.depth[j]! - s.depth[i]!) * f) * v;
  out.x = s.x[i]! + (s.x[j]! - s.x[i]!) * f + (s.nx[i]! + (s.nx[j]! - s.nx[i]!) * f) * d;
  out.y = s.y[i]! + (s.y[j]! - s.y[i]!) * f + (s.ny[i]! + (s.ny[j]! - s.ny[i]!) * f) * d;
}
