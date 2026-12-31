import { DAWN } from "../inks.ts";
import { clamp, hash, LENS, lerp, poly, ribbon, type Point } from "./knife.ts";

const RAYS = 13;
/** From a little past straight up, round to below the horizon, where the hills hide it. */
const FROM = -1.78, TO = 0.72;
/** Long and short, so that it reads as cut by hand and not as a flag. */
const REACH = [0.7, 1, 0.62, 0.92, 0.7, 1.06, 0.64, 0.96, 0.6, 1.04, 0.68, 0.9, 0.7] as const;

/** One star-edged ink: valleys at `inner`, points at `outer`. */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, inner: number, outer: number, boil: number, ink: string): void {
  const step = (TO - FROM) / RAYS; const pts: Point[] = [[cx, cy], [cx + Math.cos(FROM - 0.5) * inner, cy + Math.sin(FROM - 0.5) * inner]];
  const put = (a: number, r: number) => { pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); };
  for (let i = 0; i < RAYS; i++) {
    const a = FROM + step * (i + 0.5) + (hash(i, 3) - 0.5) * step * 0.24;
    const shake = (hash(i * 31 + boil, 9) - 0.5) * 2;
    const tip = inner + (outer - inner) * REACH[i]! * (1 + shake * 0.012);
    put(FROM + step * i, inner * (0.94 + hash(i, 6) * 0.12)); put(a + shake * 0.003, tip);
  }
  put(TO, inner); put(TO + 0.5, inner);
  ctx.fillStyle = ink; ctx.beginPath(); poly(ctx, pts); ctx.fill();
}

/** Dawn, coming in from the left. `closeness` below 0.3 shows nothing; at 1 it is the whole sky. */
export function drawDawn(ctx: CanvasRenderingContext2D, w: number, h: number, horizon: number, closeness: number, boil: number): void {
  const t = clamp((closeness - 0.3) / 0.7, 0, 1);
  if (t <= 0) return;
  const span = Math.hypot(w, h * 0.6);
  const sun = Math.min(w, h) * lerp(0.17, 0.27, t);
  const cx = lerp(-sun * 1.6, sun * 0.06, Math.pow(t, 0.8));
  const cy = lerp(horizon, horizon - h * 0.2, t);
  const valley = -cx + span * (-0.03 + 0.4 * t + 0.86 * Math.pow(t, 6));
  const tip = valley + span * (0.05 + 0.42 * Math.pow(t, 0.8));

  star(ctx, cx, cy, valley, tip, boil, DAWN.wash);
  const inner = Math.max(sun * 1.12, valley * lerp(0.66, 0.46, t));
  star(ctx, cx, cy, inner, Math.max(inner * 1.1, lerp(valley, tip, 0.62)), boil + 1, DAWN.burst);
  const heart = Math.max(sun * 1.08, inner * lerp(0.62, 0.56, t));
  star(ctx, cx, cy, heart, Math.max(heart * 1.12, lerp(inner, tip, 0.3)), boil + 2, DAWN.ray);

  // One cut down the middle of each ray, in the ink of the ring inside it.
  const step = (TO - FROM) / RAYS;
  const cuts = (r0: number, r1: number, width: number, ink: string, odd: number) => {
    ctx.fillStyle = ink; ctx.beginPath();
    for (let i = 0; i < RAYS; i++) {
      if (i % 2 !== odd) continue;
      const a = FROM + step * (i + 0.5) + (hash(i, 3) - 0.5) * step * 0.24 + (hash(i * 17 + boil, 4) - 0.5) * 0.006;
      const pts: Point[] = [];
      for (let s = 0; s <= 5; s++) { const r = lerp(r0, r1, s / 5); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      ribbon(ctx, pts, width, LENS);
    }
    ctx.fill();
  };
  const reach = tip - valley;
  if (reach > 60) {
    cuts(valley + reach * 0.02, valley + reach * 0.5, clamp(reach * 0.035, 4, 13), DAWN.ray, 1);
    cuts(inner * 1.04, inner * 1.04 + reach * 0.24, clamp(reach * 0.03, 4, 11), DAWN.core, 0);
  }

  ctx.fillStyle = DAWN.burst; ctx.beginPath(); disc(ctx, cx, cy, sun * 1.05, 30); ctx.fill();
  ctx.fillStyle = DAWN.core; ctx.beginPath(); disc(ctx, cx, cy, sun * 0.93, 28); ctx.fill();
  // Crescent cuts on the sun's face, bowed with its rim.
  ctx.fillStyle = DAWN.ray; ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const r = sun * (0.78 - i * 0.15), a0 = -0.95 + i * 0.1 + hash(i, 7) * 0.2, span2 = 1.25 - i * 0.14; const pts: Point[] = [];
    for (let s = 0; s <= 10; s++) { const a = a0 + (span2 * s) / 10; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    ribbon(ctx, pts, sun * 0.045, LENS);
  }
  ctx.fill();
}

function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, facets: number): void {
  const pts: Point[] = [];
  for (let i = 0; i < facets; i++) { const a = (i / facets) * Math.PI * 2, k = r * (1 + (hash(i, 12) - 0.5) * 0.022); pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]); }
  poly(ctx, pts);
}
