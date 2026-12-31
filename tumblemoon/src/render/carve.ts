import { createRng, type Rng } from "../engine/prng.ts";

/** Anything a path can be drawn into: a context or a Path2D. */
export type PathSink = Pick<Path2D, "moveTo" | "lineTo" | "quadraticCurveTo" | "bezierCurveTo" | "closePath">;

/**
 * One gouge: a tapered lens from (x0, y0) to (x1, y1). `bend` bows it sideways, `width` is
 * its fattest point, `belly` (0 to 1) says where along its length that is. This is the only
 * way tone is made in this game, so everything that shades, shades with this.
 */
export function gouge(p: PathSink, x0: number, y0: number, x1: number, y1: number, width: number, bend = 0, belly = 0.4): void {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const mx = x0 + dx * belly + nx * bend, my = y0 + dy * belly + ny * bend;
  p.moveTo(x0, y0);
  p.quadraticCurveTo(mx + nx * width, my + ny * width, x1, y1);
  p.quadraticCurveTo(mx - nx * width, my - ny * width, x0, y0);
  p.closePath();
}

/** Closed polygon through points with small hand-cut wobble on each vertex. */
export function cutShape(p: PathSink, points: readonly (readonly [number, number])[], wobble: number, rng: Rng): void {
  points.forEach(([x, y], i) => {
    const px = x + rng.range(-wobble, wobble), py = y + rng.range(-wobble, wobble);
    if (i === 0) p.moveTo(px, py); else p.lineTo(px, py);
  });
  p.closePath();
}

/** A disc cut with a knife: many short straight facets. */
export function cutDisc(p: PathSink, cx: number, cy: number, r: number, wobble: number, rng: Rng, facets = Math.max(14, Math.round(r * 0.5))): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < facets; i++) { const a = (i / facets) * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  cutShape(p, pts, wobble, rng);
}

/** A repeatable random source tied to a place, so art never flickers between frames. */
export const rngAt = (a: number, b = 0): Rng => createRng((Math.imul(Math.round(a) | 0, 73856093) ^ Math.imul(Math.round(b) | 0, 19349663)) >>> 0);

/** The boil: hand-animated things advance eight times a second. Frozen under reduced motion. */
export const boilFrame = (time: number, reduced: boolean): number => (reduced ? 0 : Math.floor(time * 8));
