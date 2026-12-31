import { boilFrame, rngAt } from "../carve.ts";
import type { Inks } from "../inks.ts";
import type { Painting } from "../types.ts";
import { drawDawn } from "./dawn.ts";
import { clamp, LENS, poly, ribbon, type Point } from "./knife.ts";
import { bakeMoon, drawMoon, type MoonArt } from "./moon.ts";

/** A distant range, drawn once and repeated: at these parallaxes the repeat is minutes apart. */
interface Range { period: number; parallax: number; lift: number; base: number; body: Path2D; cuts: Path2D | null }
interface SkyArt { width: number; height: number; phase: number; gouges: Path2D; stars: Path2D; moon: MoonArt }

const FAR_PERIOD = 2600;
/** Tablelands and one broken peak: straight cuts, flat tops. */
const FAR: readonly Point[] = [
  [0, 96], [110, 118], [176, 176], [204, 232], [398, 244], [426, 226], [446, 168], [560, 132], [700, 112], [812, 150], [884, 226], [938, 306], [962, 292],
  [1004, 330], [1040, 284], [1062, 288], [1126, 210], [1230, 164], [1380, 132], [1496, 172], [1530, 226], [1716, 236], [1738, 196], [1770, 190], [1900, 198],
  [1932, 150], [2060, 112], [2220, 128], [2262, 156], [2380, 160], [2408, 124], [2600, 96],
];
/** Low enough that no peak ever crosses the moon. */
const TALL = 0.76;
const NEAR_PERIOD = 3400;
const TAU = Math.PI * 2;
/** Rounded downs, to set against the tablelands behind. */
function nearHeight(x: number): number {
  const u = (x / NEAR_PERIOD) * TAU;
  return 84 + 46 * Math.sin(u * 3 + 0.6) + 26 * Math.sin(u * 5 + 2.4) + 12 * Math.sin(u * 11 + 1);
}

function bakeFar(): Range {
  const body = new Path2D(); const rng = rngAt(11, 3);
  body.moveTo(-2, 1200);
  FAR.forEach(([x, y], i) => {
    body.lineTo(i === 0 ? -2 : x, -y * TALL);
    const next = FAR[i + 1];
    if (next && next[0] - x > 60) { const t = rng.range(0.35, 0.65); body.lineTo(x + (next[0] - x) * t, -(y + (next[1] - y) * t + rng.range(-4, 4)) * TALL); }
  });
  body.lineTo(FAR_PERIOD + 2, 1200); body.closePath();
  return { period: FAR_PERIOD, parallax: 0.05, lift: 0.05, base: 0.655, body, cuts: null };
}

function bakeNear(): Range {
  const body = new Path2D(), cuts = new Path2D(); const rng = rngAt(12, 8);
  const outline: Point[] = [[-2, 1200]];
  for (let x = 0; x <= NEAR_PERIOD; x += 34) {
    const edge = x === 0 || x === NEAR_PERIOD;
    outline.push([x === 0 ? -2 : edge ? x + 2 : x, -nearHeight(x) + (edge ? 0 : rng.range(-1.6, 1.6))]);
  }
  outline.push([NEAR_PERIOD + 2, 1200]); poly(body, outline);
  // A few far-off thorn trees, in the same ink, to give the distance a size.
  for (const at of [310, 365, 1010, 1540, 1585, 1660, 2260, 2905, 2950]) {
    const y = -nearHeight(at) + 3, s = rng.range(0.75, 1.1);
    ribbon(body, [[at, y], [at + s, y - 11 * s]], 2.6 * s, () => 1);
    for (const lean of [-9, 8]) ribbon(body, [[at + s, y - 10 * s], [at + lean * s, y - 20 * s]], 1.9 * s, () => 1);
    poly(body, ([[-23, -17], [-14, -22], [-3, -25], [9, -24], [18, -20], [25, -16.5], [10, -18], [-7, -17]] as const).map(([a, b]) => [at + a * s, y + b * s]));
  }
  // Sparse cuts that follow the fall of the hills, on the side that faces the moon.
  for (let row = 0; row < 4; row++) for (let x = 20; x < NEAR_PERIOD - 180; x += 190) {
    const x0 = x + rng.range(0, 90), len = rng.range(70, 150), d = 18 + row * 25 + rng.range(-5, 5);
    const facing = nearHeight(x0) - nearHeight(x0 + len);
    if (rng.next() > 0.3 + facing * 0.02 - row * 0.07) continue;
    const pts: Point[] = [];
    for (let i = 0; i <= 6; i++) { const px = x0 + (len * i) / 6; pts.push([px, -nearHeight(px) * (1 - row * 0.08) + d]); }
    ribbon(cuts, pts, rng.range(3.4, 5.4) - row * 0.4, LENS, rng);
  }
  return { period: NEAR_PERIOD, parallax: 0.13, lift: 0.1, base: 0.735, body, cuts };
}

/** Where the moon hangs: upper right, below any corner button and clear of the label at the left. */
export function moonPlace(w: number, h: number): { x: number; y: number; r: number } {
  const small = Math.min(w, h); const tall = h > w;
  const r = clamp(small * (tall ? 0.165 : 0.142), 40, 190);
  return { x: w - Math.max(r * 1.45, w * (tall ? 0.24 : 0.2)), y: Math.max(r + 22, h * (tall ? 0.2 : 0.235)), r };
}

function bakeSky(w: number, h: number, phase: number): SkyArt {
  const { x, y, r } = moonPlace(w, h); const rng = rngAt(5, 21);
  const unit = clamp(Math.min(w, h) / 900, 0.62, 1.4);
  const stars = new Path2D(); const placed: [number, number, number][] = [];
  const wanted = Math.round(clamp((w * h) / 62000, 9, 26));
  for (let tries = 0; tries < 400 && placed.length < wanted; tries++) {
    const sx = rng.range(0.03, 0.97) * w, sy = rng.range(0.04, 0.5) * h;
    if (Math.hypot(sx - x, sy - y) < r * 1.9 || (sx < 250 && sy < 120)) continue;
    if (placed.some(([a, b]) => Math.hypot(sx - a, sy - b) < 74 * unit)) continue;
    const big = placed.length < 4; const s = (big ? rng.range(11, 15) : rng.range(5, 7.5)) * unit;
    placed.push([sx, sy, s]);
    const tilt = rng.range(-0.25, 0.25);
    // Two nicks crossed for the bright ones, one flick of the knife for the rest.
    const nick = (a: number, len: number, width: number) => {
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      ribbon(stars, [[sx - dx, sy - dy], [sx - dx * 0.25, sy - dy * 0.25], [sx + dx * 0.25, sy + dy * 0.25], [sx + dx, sy + dy]], width, (t) => (t === 0 || t === 1 ? 0 : 1));
    };
    if (big) { nick(tilt - Math.PI / 2, s, s * 0.34); nick(tilt, s * 0.7, s * 0.34); } else nick(tilt - Math.PI / 2 + 0.5, s, s * 0.62);
  }

  // The sky is cut in rings round the moon, thick beside it and gone within a few moons' width: any farther
  // out and a lone arc reads as rain.
  const gouges = new Path2D(); const reach = r * 2.7; let ring = 0;
  for (let d = r + 19 * unit; d < r + reach; d += (19 + ring * 1.9) * unit, ring++) {
    const near = 1 - (d - r) / reach, fill = 0.14 + 0.56 * near;
    let a = rng.range(0, TAU); const end = a + TAU;
    while (a < end) {
      const len = rng.range(90, 230) * unit * (0.7 + 0.3 * near), sweep = Math.min(1.9, len / d);
      const gap = (sweep * (1 - fill)) / fill * rng.range(0.6, 1.4);
      const mx = x + Math.cos(a + sweep / 2) * d, my = y + Math.sin(a + sweep / 2) * d;
      const clear = placed.every(([sx, sy, s]) => Math.abs(Math.hypot(sx - x, sy - y) - d) > s + 6 || Math.hypot(sx - mx, sy - my) > len / 2 + s);
      if (a + sweep < end && clear) {
        const pts: Point[] = []; const n = Math.max(5, Math.ceil(len / 18));
        for (let i = 0; i <= n; i++) { const b = a + (sweep * i) / n; pts.push([x + Math.cos(b) * d, y + Math.sin(b) * d]); }
        ribbon(gouges, pts, rng.range(3.2, 5 + near * 2.2) * unit, LENS, rng);
      }
      a += sweep + gap;
    }
  }
  return { width: w, height: h, phase, gouges, stars, moon: bakeMoon(x, y, r, phase) };
}

export interface Backdrop {
  draw(p: Painting, inks: Inks, dawn: number): void;
}

export function createBackdrop(): Backdrop {
  const far = bakeFar(), near = bakeNear(); let sky: SkyArt | null = null;
  const range = (p: Painting, r: Range, ink: string, cut: string) => {
    const { ctx, width, height, camera } = p;
    const scale = (height / 900) * Math.pow(clamp(camera.zoom * (900 / height), 0.5, 1.6), 0.18);
    const parallax = r.parallax * (p.view.reducedMotion ? 0.5 : 1);
    const y = height * r.base + clamp((-200 - camera.y) * camera.zoom * r.lift, -0.1 * height, 0.1 * height);
    const span = r.period * scale;
    let x = width / 2 - camera.x * parallax * scale; x -= Math.ceil(x / span) * span;
    for (; x < width; x += span) {
      ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
      ctx.fillStyle = ink; ctx.fill(r.body);
      if (r.cuts) { ctx.fillStyle = cut; ctx.fill(r.cuts); }
      ctx.restore();
    }
  };
  return {
    draw(p, k, dawn) {
      const { ctx, width, height, view } = p;
      if (!sky || sky.width !== width || sky.height !== height || sky.phase !== view.moonPhase) sky = bakeSky(width, height, view.moonPhase);
      ctx.fillStyle = k.sky; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = k.skyCut; ctx.fill(sky.gouges);
      ctx.fillStyle = k.paper; ctx.fill(sky.stars);
      drawDawn(ctx, width, height, height * 0.6, dawn, boilFrame(view.time, view.reducedMotion) % 3);
      drawMoon(ctx, sky.moon, k);
      range(p, far, k.far, k.skyCut);
      range(p, near, k.near, k.hill);
    },
  };
}
