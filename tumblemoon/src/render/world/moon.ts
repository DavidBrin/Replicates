import { rngAt } from "../carve.ts";
import type { Inks } from "../inks.ts";
import { LENS, poly, ribbon, type Point } from "./knife.ts";

const TILT = -0.36;
const FACETS = 44;

/**
 * The lit part of a disc of radius 1 at a phase (0 new, 0.5 full), as seen from the north:
 * it waxes from the right. One limb, then the terminator, which is half an ellipse.
 */
export function litShape(phase: number, n = 24): Point[] {
  const p = ((phase % 1) + 1) % 1;
  const side = p <= 0.5 ? 1 : -1; const squeeze = Math.cos(2 * Math.PI * p);
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (Math.PI * i) / n; out.push([side * Math.cos(a), Math.sin(a)]); }
  for (let i = n - 1; i > 0; i--) { const a = -Math.PI / 2 + (Math.PI * i) / n; out.push([side * squeeze * Math.cos(a), Math.sin(a)]); }
  return out;
}

/**
 * People see a rabbit in the moon, or a face. Here the seas are a pangolin asleep on its side of the
 * hill: a round back, a long head laid on its own tail, the tail brought round underneath.
 */
const BACK: readonly Point[] = [
  [-0.27, -0.1], [-0.24, -0.33], [-0.08, -0.52], [0.16, -0.6], [0.41, -0.51], [0.6, -0.28], [0.69, 0.02], [0.65, 0.3],
  [0.52, 0.53], [0.27, 0.68], [-0.04, 0.75], [-0.34, 0.73], [-0.6, 0.62], [-0.79, 0.45],
];
const TAIL_OVER: readonly Point[] = [[-0.79, 0.45], [-0.62, 0.43], [-0.42, 0.42]];
const HEAD: readonly Point[] = [[-0.42, 0.34], [-0.62, 0.32], [-0.8, 0.29], [-0.87, 0.25], [-0.86, 0.2], [-0.75, 0.13], [-0.64, 0.04], [-0.55, -0.05], [-0.47, -0.09]];
const EAR: readonly Point[] = [[-0.47, -0.09], [-0.47, -0.16], [-0.41, -0.2], [-0.35, -0.15], [-0.33, -0.05]];
/** Drawn a little small, so that it lies inside the moon and never touches the rim. */
const SIZE = 0.95;

/** A smooth line through every point given. */
function through(points: readonly Point[], n = 5): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)]!, b = points[i]!, c = points[i + 1]!, d = points[Math.min(points.length - 1, i + 2)]!;
    for (let j = 0; j < n; j++) {
      const t = j / n; const mix = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push(points.at(-1)!); return out;
}

/** The back and the outside of the tail, stepped where each big scale ends; the steps die away toward the tail's tip. */
function scaledBack(steps: number): Point[] {
  const line = through(BACK, 12), out: Point[] = [];
  line.forEach(([x, y], i) => {
    const u = (i / (line.length - 1)) * steps, k = u - Math.floor(u); const lift = 0.055 * Math.min(1, (1 - i / (line.length - 1)) * 2.2) * k;
    const dx = x - 0.14, dy = y - 0.06, len = Math.hypot(dx, dy); out.push([x + (dx / len) * lift, y + (dy / len) * lift]);
  });
  return out;
}

export interface MoonArt { x: number; y: number; r: number; disc: Path2D; lit: Path2D; seas: Path2D; seaCuts: Path2D; night: Path2D; pits: Path2D }

export function bakeMoon(x: number, y: number, r: number, phase: number): MoonArt {
  const rng = rngAt(71, 5);
  const cos = Math.cos(TILT) * r, sin = Math.sin(TILT) * r;
  const at = (px: number, py: number): Point => [x + px * cos - py * sin, y + px * sin + py * cos];
  const facet = (i: number) => 1 + (Math.sin(i * 12.9898) * 0.5) * 0.016;
  const rim: Point[] = [];
  for (let i = 0; i < FACETS; i++) { const a = (i / FACETS) * Math.PI * 2; const k = facet(i); rim.push(at(Math.cos(a) * k, Math.sin(a) * k)); }
  const disc = new Path2D(); poly(disc, rim);

  const lit = new Path2D();
  // Inset a hair so the unlit body always shows as a cut line around the light.
  poly(lit, litShape(phase).map(([px, py], i) => { const k = 0.955 + Math.sin(i * 7.13) * 0.007; return at(px * k, py * k); }));

  const seas = new Path2D(), seaCuts = new Path2D(), pits = new Path2D();
  const draw = (points: readonly Point[]): Point[] => points.map(([px, py]) => at(px * SIZE + 0.03, py * SIZE - 0.02));
  poly(seas, draw([...scaledBack(11), ...through(TAIL_OVER), ...through(HEAD), ...through(EAR)]));
  const cut = (width: number, points: readonly Point[]) => { ribbon(seaCuts, draw(through(points)), width * r, LENS); };
  // The hollow between the belly and the tail it lies on, and the chin's shadow over the paw.
  cut(0.095, [[-0.8, 0.37], [-0.5, 0.42], [-0.2, 0.48], [0.1, 0.47], [0.33, 0.36], [0.46, 0.17]]);
  cut(0.055, [[-0.42, 0.33], [-0.3, 0.3], [-0.2, 0.21], [-0.15, 0.06]]);
  // The fold of the haunch.
  cut(0.055, [[0.13, 0.36], [0.09, 0.22], [0.19, 0.1], [0.36, 0.08]]);
  // Asleep: one shut eye.
  cut(0.05, [[-0.6, 0.1], [-0.54, 0.155], [-0.45, 0.12]]);
  // A few big scales.
  for (const [px, py] of [[-0.02, -0.26], [0.24, -0.33], [0.1, -0.04], [0.4, -0.12]] as const) cut(0.07, [[px - 0.03, py - 0.13], [px + 0.09, py - 0.04], [px + 0.07, py + 0.09], [px - 0.05, py + 0.13]]);
  for (const [px, py] of [[0.36, 0.5], [0.07, 0.61], [-0.25, 0.6]] as const) cut(0.05, [[px + 0.05, py - 0.06], [px - 0.03, py - 0.02], [px - 0.03, py + 0.06]]);
  // Small craters: a crescent of shade each.
  for (const [px, py, size] of [[-0.5, -0.54, 0.12], [-0.7, -0.24, 0.06], [-0.2, -0.78, 0.055]] as const) {
    const pts: Point[] = []; for (let j = 0; j <= 7; j++) { const a = 1.5 + (j / 7) * 3; pts.push(at(px + Math.cos(a) * size, py + Math.sin(a) * size)); }
    ribbon(pits, pts, size * 0.62 * r, LENS);
  }

  // The night side: a few cuts round the rim, so the dark still has a form.
  const night = new Path2D();
  for (let j = 0; j < 6; j++) {
    const k = 0.92, a0 = (j * Math.PI * 2) / 6, span = rng.range(0.5, 0.85); const pts: Point[] = [];
    for (let s = 0; s <= 8; s++) { const a = a0 + (span * s) / 8; pts.push(at(Math.cos(a) * k, Math.sin(a) * k)); }
    ribbon(night, pts, 0.04 * r, LENS, rng);
  }
  return { x, y, r, disc, lit, seas, seaCuts, night, pits };
}

export function drawMoon(ctx: CanvasRenderingContext2D, m: MoonArt, k: Inks): void {
  ctx.fillStyle = k.skyCut; ctx.fill(m.disc);
  // The sleeper is there on the dark side too, a tone down, so no phase cuts it in half.
  ctx.fillStyle = k.sky; ctx.fill(m.night); ctx.fill(m.seas);
  ctx.fillStyle = k.skyCut; ctx.fill(m.seaCuts);
  ctx.fillStyle = k.paper; ctx.fill(m.lit);
  ctx.save(); ctx.clip(m.lit);
  ctx.fillStyle = k.skyCut; ctx.fill(m.seas); ctx.fill(m.pits);
  ctx.fillStyle = k.paper; ctx.fill(m.seaCuts);
  ctx.restore();
}
