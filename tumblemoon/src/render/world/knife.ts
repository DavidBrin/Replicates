import type { Rng } from "../../engine/prng.ts";
import type { PathSink } from "../carve.ts";

export type Point = readonly [number, number];
/** Width along a stroke, 0 to 1, as a share of its fattest point. */
export type Profile = (t: number) => number;

/** A gouge: quick in, fattest early, long way out. */
export const LENS: Profile = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.8);
/** Fat at the root, pointed at the tip. */
export const LEAF: Profile = (t) => Math.pow(1 - t, 0.62) * (0.72 + 0.28 * Math.min(1, t * 5));
export const LIMB: Profile = (t) => 1 - 0.55 * t;
/** A long even cut with short pointed ends. */
export const LINE: Profile = (t) => Math.min(1, t * 9, (1 - t) * 6);

/** Any curved stroke of the knife: `gouge` in carve.ts for a line that has to follow something. */
export function ribbon(p: PathSink, points: readonly Point[], width: number, profile: Profile, rng: Rng | null = null, rough = 0.12): void {
  const n = points.length - 1;
  if (n < 1) return;
  const back: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = points[i]!;
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(n, i + 1)]!;
    const dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy) || 1;
    const half = (width / 2) * Math.max(0, profile(i / n));
    const l = half * (rng ? 1 + rng.range(-rough, rough) : 1), r = half * (rng ? 1 + rng.range(-rough, rough) : 1);
    const nx = -dy / len, ny = dx / len;
    if (i === 0) p.moveTo(x + nx * l, y + ny * l); else p.lineTo(x + nx * l, y + ny * l);
    back.push(x - nx * r, y - ny * r);
  }
  for (let i = back.length - 2; i >= 0; i -= 2) p.lineTo(back[i]!, back[i + 1]!);
  p.closePath();
}

/** Points on a quadratic curve. */
export function bow(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 6): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
  return out;
}

/** Twice the area inside a closed shape; the sign says which way round it was cut. */
export const twiceArea = (points: readonly Point[]): number => points.reduce((sum, [x, y], i) => { const [a, b] = points[(i + 1) % points.length]!; return sum + x * b - a * y; }, 0);

/** A closed shape, always wound the way `ribbon` winds, so that overlaps in one path add up and never cancel to a hole. */
export function poly(p: PathSink, points: readonly Point[]): void {
  const n = points.length, back = twiceArea(points) > 0;
  for (let i = 0; i < n; i++) { const [x, y] = points[back ? n - 1 - i : i]!; if (i === 0) p.moveTo(x, y); else p.lineTo(x, y); }
  p.closePath();
}

/** A repeatable 0 to 1 for a whole number: cheaper than an Rng when one value is all that is needed. */
export function hash(n: number, salt: number): number {
  let h = (Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(salt + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** -1 to 1, straight lines between random values `step` apart: the wobble of a hand-pushed knife. */
export function wobble(x: number, step: number, salt: number): number {
  const k = Math.floor(x / step), t = x / step - k;
  const a = hash(k, salt), b = hash(k + 1, salt);
  return (a + (b - a) * t) * 2 - 1;
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
