import type { Land, Terrain } from "../../engine/terrain.ts";
import { WATER_Y } from "../../engine/terrain.ts";
import type { Rng } from "../../engine/prng.ts";
import { rngAt } from "../carve.ts";
import { hash, LENS, lerp, LINE, poly, ribbon, wobble, type Point } from "./knife.ts";
import { FLORA, newPlates, signpost, type Plates } from "./plants.ts";

/** Far enough down that no camera sees under it. */
const FLOOR = 3400;
export const CHUNK = 420;
export const BOIL_FRAMES = 3;
/** Gouges are sorted by how far the camera can pull back before they are too thin to print. */
export const TIERS = [5.4, 3.8, 2.6] as const;

export interface Chunk {
  key: number; land: number; x0: number; x1: number;
  body: Path2D; edge: Path2D; contour: Path2D; salt: Path2D;
  gouges: Path2D[]; deep: Path2D; deepGouges: Path2D[];
  rocks: Plates; plants: Plates[]; grass: Path2D[];
}
export interface Water { land: number; x0: number; x1: number; body: Path2D; line: Path2D; ripples: Path2D[]; nearBed: Bed; farBed: Bed }
interface Bed { bank: Path2D; deep: Path2D }

/** How each land's ground is cut: length and width of the gouges, how full, and how deep the dark begins. */
const CUTS = [
  { len: 128, width: 7, fill: 0.62, dark: 168 },
  { len: 96, width: 7.4, fill: 0.62, dark: 158 },
  { len: 150, width: 7.6, fill: 0.56, dark: 176 },
  { len: 190, width: 5.6, fill: 0.5, dark: 188 },
  { len: 88, width: 6.6, fill: 0.66, dark: 160 },
  { len: 112, width: 7, fill: 0.6, dark: 162 },
] as const;
const ROWS = [38, 54, 71, 90, 111, 134, 160, 190, 224, 264, 312, 370, 440, 530, 640, 780] as const;

const tiered = (): Path2D[] => TIERS.map(() => new Path2D());
const tierOf = (width: number): number => { const i = TIERS.findIndex((w) => width >= w); return i < 0 ? TIERS.length - 1 : i; };

/** The hill's shape as it is felt some way down: the deeper, the smoother. Blind past `limit`, so a ramp's lines run on to its lip. */
function contourAt(t: Terrain, x: number, depth: number, limit: number): number {
  const k = depth * 0.8; const h = (at: number) => t.height(Math.min(at, limit));
  return (h(x - k) + h(x - k * 0.5) + h(x) + h(x + k * 0.5) + h(x + k)) / 5 + depth;
}

/** The visible edge: the true ground, give or take a knife's wobble no foot would notice. */
const edgeY = (t: Terrain, x: number): number => t.height(x) + wobble(x, FACET * 2, 1) * 1.2;
/** Length of one straight cut along the edge. */
const FACET = 13;

/** Where the dark overprint starts, before its edge is broken up by gouges. */
const darkDepth = (x: number, base: number): number => base + wobble(x, 430, 33) * 36 + wobble(x, 90, 34) * 5;

/** The height at which the dark overprint begins, never close to the surface. */
export function darkEdge(t: Terrain, land: Land, x: number): number {
  return Math.max(contourAt(t, x, darkDepth(x, CUTS[land.index % CUTS.length]!.dark), land.lipX - 1), t.height(x) + 70);
}

export const chunksIn = (land: Land): number => Math.max(1, Math.round((land.waterX0 - land.x0) / CHUNK));

export function bakeChunk(t: Terrain, land: Land, index: number, key: number): Chunk {
  const count = chunksIn(land), size = (land.waterX0 - land.x0) / count;
  const x0 = land.x0 + size * index, x1 = index === count - 1 ? land.waterX0 : x0 + size;
  const kind = land.index % CUTS.length; const style = CUTS[kind]!;
  const limit = land.lipX - 1;

  const xs: number[] = [x0];
  for (let k = Math.floor(x0 / FACET) + 1; k * FACET < x1; k++) xs.push(k * FACET);
  // The lip and the cliff under it are the only corners in the land: keep them sharp.
  if (land.lipX > x0 && land.lipX <= x1) { xs.push(land.lipX, land.lipX + 8, land.lipX + 16, land.lipX + 30, land.lipX + 38); xs.sort((a, b) => a - b); }
  xs.push(x1);

  const body = new Path2D(), edge = new Path2D();
  // A little overlap to the right, or a pale seam shows between neighbours.
  const tail = index === count - 1 ? 0 : 3;
  body.moveTo(x0, FLOOR);
  xs.forEach((x, i) => { const y = edgeY(t, x); body.lineTo(x, y); if (i === 0) edge.moveTo(x, y); else edge.lineTo(x, y); });
  if (tail) body.lineTo(x1 + tail, edgeY(t, x1 + tail));
  body.lineTo(x1 + tail, FLOOR); body.closePath();

  // One contour line just inside the edge, lifted from the lino every so often.
  const contour = new Path2D();
  const inner = (x: number): Point => { const s = t.slope(x), k = 1 / Math.hypot(1, s), y = edgeY(t, x); return [x - s * k * 11.5, y + k * 11.5]; };
  const SPAN = 330;
  for (let k = Math.floor(x0 / SPAN); k * SPAN < x1; k++) {
    const start = k * SPAN + hash(k, 41) * 90; if (start < x0 || start >= x1) continue;
    const end = (k + 1) * SPAN + hash(k + 1, 41) * 90 - 13;
    for (const [a, b] of land.lipX > start && land.lipX < end ? [[start, land.lipX - 15], [land.lipX + 5, Math.min(end, land.waterX0 - 9)]] as const : [[start, end]] as const) {
      if (b - a < 18) continue;
      const pts: Point[] = []; const n = Math.max(3, Math.ceil((b - a) / 17));
      for (let i = 0; i <= n; i++) pts.push(inner(a + ((b - a) * i) / n));
      ribbon(contour, pts, 5.6, (u) => LINE(u) * (0.72 + 0.28 * Math.sin(u * 9 + k)), null);
    }
  }

  const deep = new Path2D(); // Runs a hair past the last chunk and before the first, to cover the seams with the shores.
  const head = index === 0 ? 2 : 0, end = tail || 2; const under: Point[] = [[x0 - head, FLOOR]];
  const boundary = (x: number) => darkEdge(t, land, x);
  const steps = Math.max(1, Math.round(size / 21));
  for (let i = 0; i <= steps; i++) { const x = x0 + ((x1 - x0) * i) / steps; under.push([i === 0 ? x - head : x, boundary(x)]); }
  under.push([x1 + end, boundary(tail ? x1 + tail : x1)], [x1 + end, FLOOR]); poly(deep, under);

  const gouges = tiered(), deepGouges = tiered();
  /** Cuts one gouge along the contour at a depth. Stops short of the cliff; gives up if what is left is a stub. */
  const along = (into: Path2D[], start: number, len: number, depth: number, width: number, rng: Rng): void => {
    const pts: Point[] = []; const n = Math.max(6, Math.ceil(len / 15));
    for (let i = 0; i <= n; i++) {
      const x = start + (len * i) / n, y = contourAt(t, x, depth, limit);
      if (x > land.lipX - 9 || y < t.height(x) + 25) break;
      pts.push([x, y]);
    }
    if (pts.length > 4) ribbon(into[tierOf(width)]!, pts, width, LENS, rng);
  };
  ROWS.forEach((depth, row) => {
    const slot = style.len * (1.2 + row * 0.05);
    for (let k = Math.floor(x0 / slot); k * slot < x1; k++) {
      const start = (k + hash(k * 37 + row, 51) * 0.6) * slot; if (start < x0 || start >= x1) continue;
      const rng = rngAt(k * 64 + row, 7 + land.index);
      const len = style.len * rng.range(0.5, 1.3), mid = start + len / 2;
      // The moon is on the right, so slopes that fall that way take more cuts.
      const facing = Math.max(-0.7, Math.min(0.7, t.slope(Math.min(mid, limit))));
      const gap = depth - darkDepth(mid, style.dark), under = gap > 0;
      const chance = under ? 0.42 * Math.pow(0.9, row - 6) + facing * 0.15 : style.fill * (1.12 - row * 0.05) + facing * 0.55;
      // Leave the boundary to its own cuts.
      if (rng.next() > chance || (gap > -20 && gap < 30)) continue;
      const width = (under ? 5.6 : style.width * (1.06 - row * 0.05)) * rng.range(0.55, 1.35);
      along(under ? deepGouges : gouges, start, len, depth + rng.range(-3.5, 3.5), width, rng);
    }
  });
  // The dark's edge is where two sets of cuts meet: tongues of dark reaching up, tongues of light reaching down.
  const TONGUE = 58;
  for (let k = Math.floor(x0 / TONGUE); k * TONGUE < x1; k++) for (const side of [-1, 1]) {
    const start = (k + hash(k * 5 + side, 55) * 0.7) * TONGUE; if (start < x0 || start >= x1) continue;
    const rng = rngAt(k * 4 + side, 57 + land.index); if (rng.chance(0.14)) continue;
    const len = rng.range(70, 150), base = darkDepth(start + len / 2, style.dark);
    along(side < 0 ? [deep, deep, deep] : deepGouges, start, len, base + side * rng.range(3, 15), rng.range(9, 15), rng);
    if (rng.chance(0.55)) along(side < 0 ? [deep, deep, deep] : deepGouges, start + rng.range(10, 50), len * 0.7, base + side * rng.range(19, 28), rng.range(5.4, 8), rng);
  }

  // Ink salt: pinholes where the roller missed.
  const salt = new Path2D(); const pin = rngAt(x0, 61);
  for (let i = 0; i < 70; i++) {
    const x = pin.range(x0, x1), y = t.height(x) + 28 + Math.pow(pin.next(), 1.4) * 460, s = pin.range(0.9, 1.9);
    if (y > boundary(x) - 4 && pin.chance(0.4)) continue;
    salt.moveTo(x, y); salt.lineTo(x + s, y + s * 0.3); salt.lineTo(x + s * 0.7, y + s * 1.2); salt.closePath();
  }

  return { key, land: land.index, x0, x1, body, edge, contour, salt, gouges, deep, deepGouges, ...plantUp(t, land, x0, x1, kind) };
}

/** Everything that stands on this stretch, cut once for each frame of the boil. Rocks are cut once. */
function plantUp(t: Terrain, land: Land, x0: number, x1: number, kind: number): Pick<Chunk, "rocks" | "plants" | "grass"> {
  const flora = FLORA[kind]!; const rng = rngAt(x0, 80 + land.index);
  const rocks = newPlates(); const plants: Plates[] = [], grass: Path2D[] = [];
  const stands: { x: number; big: boolean; scale: number; flip: boolean; pick: number }[] = [];
  const keepOff = (x: number) => t.kindAt(x) === "ramp" || x > land.lipX - 30 || Math.abs(x - land.slideX) < 130 || (land.index > 0 && x < land.x0 + 90);
  if (rng.chance(flora.share)) {
    // The best of a few spots: high, and not on the side the pangolin rolls down.
    let best = 0, score = -Infinity;
    for (let i = 0; i < 16; i++) {
      const x = lerp(x0, x1, rng.range(0.06, 0.94)); const slope = t.slope(x);
      if (slope > 0.06 || slope < -0.62 || keepOff(x) || t.slope(x + flora.foot + 16) > 0.4) continue;
      // Troughs are where the pangolin is steered through: leave them open.
      const rise = (t.height(x - 260) + t.height(x + 260)) / 2 - t.height(x); if (rise < 8) continue;
      const s = rise - Math.abs(slope) * 60 + rng.range(0, 50); if (s > score) { score = s; best = x; }
    }
    if (score > -Infinity) stands.push({ x: best, big: true, scale: rng.range(0.92, 1.18), flip: false, pick: rng.int(0, 99) });
  }
  for (let i = 0; i < 3; i++) {
    const x = lerp(x0, x1, (i + rng.range(0.1, 0.9)) / 3); if (rng.chance(0.42) || keepOff(x)) continue;
    if (stands.some((s) => Math.abs(s.x - x) < (s.big ? flora.reach + 34 : 76))) continue;
    // Plates come several in a row, each one set on its own bit of slope.
    const run = flora.lies.has(flora.small[0]!) ? rng.int(3, 5) : 1;
    for (let j = 0; j < run; j++) if (!keepOff(x + j * 33)) stands.push({ x: x + j * 33, big: false, scale: rng.range(0.78, 1), flip: run === 1 && rng.chance(0.5), pick: rng.int(0, 99) });
  }
  const tufts: { x: number; n: number; h: number }[] = [];
  for (let x = x0 + rng.range(0, 60); x < x1; x += rng.range(34, 130)) if (!keepOff(x) || t.kindAt(x) === "ramp") tufts.push({ x, n: rng.int(3, 6), h: rng.range(11, 21) });

  if (land.slideX >= x0 && land.slideX < x1) signpost({ plates: rocks, x: land.slideX, y: t.height(land.slideX), scale: 1, flip: false, turn: 0, tremble: 0, seed: 0, frame: 0 }, rng);

  for (let frame = 0; frame < BOIL_FRAMES; frame++) {
    const plates = newPlates(), blades = new Path2D();
    for (const s of stands) {
      const shapes = s.big ? flora.large : flora.small; const shape = shapes[s.pick % shapes.length]!; const still = flora.rock.has(shape);
      if (still && frame > 0) continue;
      const y = t.height(s.x) + (s.big ? 5 + Math.abs(t.slope(s.x)) * flora.foot : 2);
      shape({ plates: still ? rocks : plates, x: s.x, y, scale: s.scale, flip: s.flip, turn: flora.lies.has(shape) ? Math.atan(t.slope(s.x)) : 0, tremble: still ? 0 : s.big ? 0.85 : 0.6, seed: Math.round(s.x), frame }, rngAt(s.x, 90));
    }
    for (const f of tufts) {
      const r = rngAt(f.x, 95), sway = (hash(Math.round(f.x) * 3 + frame, 96) - 0.5) * 2.6;
      for (let i = 0; i < f.n; i++) {
        const u = (i + 0.5) / f.n - 0.5, bx = f.x + u * 15, y = t.height(bx) + 3, h = f.h * (1 - Math.abs(u) * 0.8) * r.range(0.8, 1.15);
        const tx = bx + u * 19 + 3 + sway;
        ribbon(blades, [[bx, y], [lerp(bx, tx, 0.35), y - h * 0.6], [tx, y - h - 3]], 4.4, (v) => (v === 1 ? 0 : 1 - v * 0.4));
      }
    }
    plants.push(plates); grass.push(blades);
  }
  return { rocks, plants, grass };
}

export function bakeWater(t: Terrain, land: Land): Water {
  const x0 = land.waterX0, x1 = land.waterX1, w = x1 - x0; const rng = rngAt(x0, 120);
  const body = new Path2D(); body.moveTo(x0 - 2, WATER_Y); body.lineTo(x1 + 2, WATER_Y); body.lineTo(x1 + 2, FLOOR); body.lineTo(x0 - 2, FLOOR); body.closePath();
  const line = new Path2D(); const top: Point[] = []; const n = Math.ceil(w / 24);
  for (let i = 0; i <= n; i++) top.push([x0 + (w * i) / n, WATER_Y + 1.5 + wobble(x0 + (w * i) / n, 24, 121) * 0.8]);
  ribbon(line, top, 4.2, (u) => LINE(u) * (0.75 + 0.25 * Math.sin(u * 23)));

  const ripples = tiered();
  for (let row = 0, d = 15; row < 13; row++, d += 13 + row * 4.2) {
    const inset = 14 + Math.max(0, d - 20) * 0.62; let x = x0 + inset + rng.range(0, 120);
    while (x < x1 - inset) {
      const len = rng.range(54, 150) * (1 - row * 0.03);
      if (x + len < x1 - inset && rng.next() < 0.78 - row * 0.045) {
        const pts: Point[] = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push([x + len * u, WATER_Y + d + Math.sin(u * Math.PI * 2) * 2.2]); }
        const width = rng.range(4, 7) * (1 - row * 0.03); ribbon(ripples[tierOf(width)]!, pts, width, LENS, rng);
      }
      x += len + rng.range(16, 90);
    }
  }
  // Both shores run on under the water, dark below light, so that neither ends in a wall.
  const shelf = (from: number, dir: 1 | -1, top: number): Path2D => {
    const p = new Path2D(); p.moveTo(from - dir * 3, top); p.lineTo(from, top); let x = from, y = top, i = 0;
    while (y < FLOOR && Math.abs(x - from) < w * 0.6) {
      const run = 34 + hash(i, 130 + dir) * 46; const drop = run * (0.62 + i * 0.05) * (0.7 + hash(i, 133 + dir) * 0.6);
      x += dir * run; y += drop; p.lineTo(x - dir * run * 0.35, y - drop * 0.52); p.lineTo(x, y); i++;
    }
    p.lineTo(x, FLOOR); p.lineTo(from - dir * 3, FLOOR); p.closePath(); return p;
  };
  const bed = (from: number, dir: 1 | -1, owner: Land): Bed => ({ bank: shelf(from, dir, WATER_Y + 3), deep: shelf(from, dir, darkEdge(t, owner, from)) });
  return { land: land.index, x0, x1, body, line, ripples, nearBed: bed(x0, 1, land), farBed: bed(x1, -1, t.land(land.index + 1)) };
}
