import { gouge } from "../carve.ts";
import type { Pelt } from "../inks.ts";
import type { Figure } from "./figure.ts";
import { bendSpine, createSpine, flank, FLOOR, SAMPLES, TAIL_ROOT, type Spine } from "./spine.ts";

type Ctx = CanvasRenderingContext2D;

export interface Outline { paper: string; key: string; /** Width of each of the two lines, in the units being drawn. */ width: number }

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Toward the moon: up and to the right. */
const LIGHT_X = 0.55, LIGHT_Y = -0.835;

const BODY_COLUMNS = 5, TAIL_COLUMNS = 6;
/** Bands across the flank, back to belly, and how far each is staggered along it. */
const BODY_ROWS = [{ from: -0.03, to: 0.5, tip: -0.13, shift: 0 }, { from: 0.36, to: 0.87, tip: 0.66, shift: 0.5 }] as const;
/** On its back the pale belly is what shows, so the scales sit lower. */
const FLOAT_ROWS = [{ from: -0.03, to: 0.4, tip: -0.1, shift: 0 }, { from: 0.28, to: 0.6, tip: 0.46, shift: 0.5 }] as const;
const TAIL_ROWS = [{ from: -0.04, to: 0.58, tip: -0.16, shift: 0 }, { from: 0.42, to: 1.03, tip: 1.08, shift: 0.5 }] as const;
type Row = { from: number; to: number; tip: number; shift: number };

interface Leg { q: number; far: boolean; front: boolean; phase: number }
const LEGS: readonly Leg[] = [
  { q: 0.14, far: true, front: true, phase: Math.PI }, { q: 0.41, far: true, front: false, phase: 0.5 },
  { q: 0.1, far: false, front: true, phase: 0 }, { q: 0.4, far: false, front: false, phase: Math.PI + 0.5 },
];

export interface PangolinArtist {
  /** Draws one animal whose contact point is the context's origin. */
  draw(ctx: Ctx, f: Figure, pelt: Pelt, line: Outline): void;
  /** The silhouette, one closed part at a time, for the ghost: `each` runs with that part as the current path. */
  silhouette(ctx: Ctx, f: Figure, each: () => void): void;
  /** The two inside cuts the ghost keeps: the coil of the tail and a shut eye. */
  inside(ctx: Ctx, f: Figure): void;
  mouth(f: Figure): { x: number; y: number };
}

export function createPangolin(): PangolinArtist {
  const s: Spine = createSpine();
  const a = { x: 0, y: 0 }, b = { x: 0, y: 0 }, c = { x: 0, y: 0 }, d = { x: 0, y: 0 }, e = { x: 0, y: 0 };
  /** The light, turned into the animal's own frame. */
  let lx = 0, ly = 0;

  /** From the contact point into the animal's own frame: ground, squash, stretch, roll, flip. */
  function enter(ctx: Ctx, f: Figure): void {
    ctx.rotate(f.tilt);
    ctx.scale(1 + f.squash * 0.75, 1 - f.squash);
    ctx.translate(0, -FLOOR + f.sink);
    if (f.stretch > 0.004) { ctx.rotate(f.heading); ctx.scale(1 + f.stretch, 1 - f.stretch * 0.7); ctx.rotate(-f.heading); }
    const cos = Math.cos(f.turn), sin = Math.sin(f.turn);
    // While it wraps up, whatever swings underneath lifts it, so it hops into the ball instead of sinking.
    let low = 0;
    const lie = (1 - f.curl) * (1 - f.sleep);
    for (let i = 0; i < SAMPLES; i += 2) { const x = s.x[i]!; low = Math.max(low, x * sin + (s.y[i]! - lie * x * x * (x > 0 ? f.bendFront : f.bendBack)) * f.side * cos); }
    ctx.translate(0, -Math.min(15, Math.max(0, low - FLOOR + 1)) * Math.max(f.sleep, smooth(0.02, 0.3, f.curl)) * (1 - f.air) * (1 - f.swim));
    ctx.rotate(f.turn); ctx.scale(1, f.side);
    const t = -(f.tilt + f.turn), x = LIGHT_X * Math.cos(t) - LIGHT_Y * Math.sin(t), y = LIGHT_X * Math.sin(t) + LIGHT_Y * Math.cos(t);
    lx = x; ly = y * f.side;
  }

  function trunk(ctx: Ctx, from: number, to: number, grow: number): void {
    for (let i = from; i <= to; i++) { const x = s.x[i]! - s.nx[i]! * grow, y = s.y[i]! - s.ny[i]! * grow; if (i === from) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    for (let i = to; i >= from; i--) { const g = s.depth[i]!; ctx.lineTo(s.x[i]! + s.nx[i]! * g, s.y[i]! + s.ny[i]! * g); }
    ctx.closePath();
  }

  function edges(ctx: Ctx, from: number, to: number): void {
    for (let i = from; i <= to; i++) { if (i === from) ctx.moveTo(s.x[i]!, s.y[i]!); else ctx.lineTo(s.x[i]!, s.y[i]!); }
    for (let i = to; i >= from; i--) { const g = s.depth[i]!, x = s.x[i]! + s.nx[i]! * g, y = s.y[i]! + s.ny[i]! * g; if (i === to && to < SAMPLES - 1) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  }

  const headScale = (f: Figure): number => lerp(1.2 - 0.12 * f.sleep, 0.86, f.curl);
  function atHead(ctx: Ctx, f: Figure): void { ctx.translate(s.neckX, s.neckY); ctx.rotate(s.neckAngle); const k = headScale(f); ctx.scale(k, k); }

  /** A long cone with a soft brow: the snout is what says pangolin and not armadillo. */
  function headShape(ctx: Ctx, f: Figure): void {
    const jaw = f.yawn * 5;
    ctx.moveTo(-7, -8.2); ctx.quadraticCurveTo(1, -11.2, 8, -8.2);
    ctx.quadraticCurveTo(14, -5.2, 24.5, -0.6); ctx.quadraticCurveTo(27.2, 0.8, 25.6, 3);
    ctx.lineTo(17, 3.2 + jaw * 0.1); 
    if (f.yawn > 0.02) { ctx.lineTo(12, 3.4); ctx.lineTo(20, 4 + jaw * 1.3); ctx.lineTo(17, 6.4 + jaw * 1.5); }
    ctx.quadraticCurveTo(10, 7.2 + jaw * 0.5, 4, 7.6); ctx.quadraticCurveTo(-2, 8.6, -8, 7.4);
    ctx.closePath();
  }

  /** Works out one leg into `d` (hip), `e` (foot) and the way the toes point. Returns false once it is tucked in. */
  function poseLeg(f: Figure, leg: Leg): number | null {
    const out = 1 - smooth(0.25, 0.8, Math.max(f.curl, f.sleep));
    if (out < 0.05) return null;
    flank(s, leg.q, leg.front ? 0.66 : 0.62, d);
    const ph = f.step + leg.phase, cos = Math.cos(ph), sin = Math.sin(ph), stride = f.stride;
    const far = leg.far ? 4 : 0;
    const gx = d.x + far + (leg.front ? 3 : -1) + cos * 7.5 * stride;
    const gy = FLOOR + (gx > 0 ? f.bendFront : f.bendBack) * gx * gx - Math.max(0, sin) * 6 * stride - (leg.far ? 1.2 : 0);
    const ax = d.x - (leg.front ? 11 : 15) + Math.sin(f.step * 0.7 + leg.phase) * 1.5 - f.wag * 5, ay = d.y + (leg.front ? 11 : 9) + far * 0.6 + f.wag * 6;
    const sx = d.x + 1 + cos * 7 * stride + (1 - stride) * 5, sy = d.y + 8 + stride * (6 + sin * 5) + far * 0.3;
    const swim = f.swim, air = f.air * (1 - swim), walk = 1 - swim - air;
    e.x = lerp(d.x, gx * walk + ax * air + sx * swim, out); e.y = lerp(d.y, gy * walk + ay * air + sy * swim, out);
    return (0.35 * Math.max(0, sin) * stride) * walk + 2.3 * air + (0.95 - cos * 0.5 * stride) * swim;
  }
  function legShape(ctx: Ctx, leg: Leg, toes: number): void {
    const w = leg.front ? 4.4 : 6, cos = Math.cos(toes), sin = Math.sin(toes);
    const dx = e.x - d.x, dy = e.y - d.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const tx = (u: number, v: number) => e.x + u * cos - v * sin, ty = (u: number, v: number) => e.y + u * sin + v * cos;
    ctx.moveTo(d.x + nx * w, d.y + ny * w); ctx.lineTo(d.x - nx * w, d.y - ny * w);
    ctx.lineTo(e.x - nx * 2.8 - dx / l * 4, e.y - ny * 2.8 - dy / l * 4);
    ctx.lineTo(tx(6.4, -3), ty(6.4, -3)); ctx.lineTo(tx(6.8, 0), ty(6.8, 0)); ctx.lineTo(tx(-2.8, 0), ty(-2.8, 0));
    ctx.lineTo(e.x + nx * 2.8 - dx / l * 4, e.y + ny * 2.8 - dy / l * 4);
    ctx.closePath();
  }
  function claws(ctx: Ctx, leg: Leg, toes: number): void {
    const len = leg.front ? 5.6 : 4.4;
    for (let i = 0; i < 2; i++) {
      const u = 6.4 - i * 3.6, v = -1.8 + i * 1.2, t = toes + 0.22 + i * 0.1, cos = Math.cos(toes), sin = Math.sin(toes);
      const x = e.x + u * cos - v * sin, y = e.y + u * sin + v * cos, px = -Math.sin(t) * 1.6, py = Math.cos(t) * 1.6;
      ctx.moveTo(x - px, y - py); ctx.lineTo(x + Math.cos(t) * len, y + Math.sin(t) * len); ctx.lineTo(x + px, y + py); ctx.closePath();
    }
  }

  /** The dark hollow the body wraps around. */
  const coreOf = (f: Figure): number => Math.max(14 * smooth(0.6, 0.95, f.curl), 10 * smooth(0.3, 0.9, f.sleep));
  function hollow(ctx: Ctx, r: number, f: Figure): void { const k = f.sleep * (1 - f.curl), x = 3 * k, y = 7 * k; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath(); }

  /** Every part of the outline. `next` runs before each and `done` after it. */
  function trace(ctx: Ctx, f: Figure, next?: () => void, done?: () => void): void {
    next?.(); trunk(ctx, 0, SAMPLES - 1, 1.2); done?.();
    const core = coreOf(f); if (core > 1) { next?.(); hollow(ctx, core, f); done?.(); }
    for (const leg of LEGS) { const toes = poseLeg(f, leg); if (toes !== null) { next?.(); legShape(ctx, leg, toes); claws(ctx, leg, toes); done?.(); } }
    if (f.curl > 0.97) return;
    next?.(); ctx.save(); atHead(ctx, f); headShape(ctx, f); ctx.restore(); done?.();
  }

  /** One column of overlapping scales, each a leaf with its free tip toward the tail. */
  function column(ctx: Ctx, rows: readonly Row[], q: number, pitch: number, cuts: boolean, whirl: number): void {
    for (const row of rows) {
      const q0 = q + row.shift * pitch, q1 = q0 + pitch * 1.62;
      if (q0 > 0.985) continue;
      flank(s, q0, row.from, a); flank(s, q0, row.to, b); flank(s, q1, row.tip, c);
      const m = q0 + pitch * 1.05;
      if (!cuts) {
        flank(s, m, row.from - 0.05, d); flank(s, m, row.to + 0.03, e);
        ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(d.x, d.y, c.x, c.y); ctx.quadraticCurveTo(e.x, e.y, b.x, b.y);
      } else {
        // The one highlight slides across the scale toward the moon as the animal turns.
        const ox = a.x - b.x, oy = a.y - b.y, wide = Math.hypot(ox, oy) || 1, facing = (ox * lx + oy * ly) / wide;
        const v = lerp(row.from, row.to, 0.5 - facing * 0.2);
        const w = 0.7 + 1.5 * Math.max(0, facing) + 0.5 * Math.abs(facing);
        flank(s, q0 + pitch * 0.42, v, d); flank(s, q0 + pitch * (1.3 + whirl * 0.5), lerp(v, row.tip, 0.62), e);
        gouge(ctx, d.x, d.y, e.x, e.y, Math.min(w, wide * 0.24), 0, 0.42);
      }
    }
  }
  function plates(ctx: Ctx, pelt: Pelt, rows: readonly Row[], start: number, pitch: number, from: number, to: number, whirl: number): void {
    // Tail end first: each scale lies over the one behind it.
    for (let i = from; i >= to; i--) {
      ctx.beginPath(); column(ctx, rows, start + i * pitch, pitch, false, whirl);
      ctx.fillStyle = pelt.scale; ctx.fill(); ctx.stroke();
      ctx.beginPath(); column(ctx, rows, start + i * pitch, pitch, true, whirl);
      ctx.fillStyle = pelt.scaleCut; ctx.fill();
    }
  }

  function face(ctx: Ctx, f: Figure, pelt: Pelt): void {
    ctx.save(); atHead(ctx, f);
    ctx.beginPath(); headShape(ctx, f); ctx.fillStyle = pelt.belly; ctx.fill(); ctx.strokeStyle = pelt.key; ctx.lineWidth = 1.3; ctx.stroke();
    // A cap of small scales, down to the brow.
    ctx.beginPath(); ctx.moveTo(-8, -8.6); ctx.quadraticCurveTo(1, -11.4, 8, -8.4); ctx.lineTo(14.5, -5.2); ctx.lineTo(8.6, -4.8); ctx.lineTo(5.2, -3); ctx.lineTo(1.5, -3.6); ctx.lineTo(-2, 0.5); ctx.lineTo(-8, 2); ctx.closePath();
    ctx.fillStyle = pelt.scale; ctx.fill(); ctx.stroke();
    ctx.beginPath(); gouge(ctx, -4, -7.2, 1.6, -7.6, 1.5); gouge(ctx, 4, -7.4, 9.8, -6, 1.3); ctx.fillStyle = pelt.scaleCut; ctx.fill();
    // Ear.
    if (f.sleep < 0.5) {
      ctx.beginPath(); ctx.moveTo(-1.6, -2.2); ctx.quadraticCurveTo(-6.6, -4.4, -6.2, 0.4); ctx.quadraticCurveTo(-5, 3.4, -1.4, 1.6); ctx.closePath();
      ctx.fillStyle = pelt.belly; ctx.fill(); ctx.stroke();
    }
    // Nose.
    ctx.beginPath(); ctx.moveTo(22.6, -1.6); ctx.lineTo(26, 0); ctx.lineTo(25.8, 3); ctx.lineTo(23, 2.4); ctx.closePath(); ctx.fillStyle = pelt.key; ctx.fill();
    // Eye.
    const ex = 8.4, ey = -0.4, big = 1 + f.curl * 0.35;
    ctx.lineWidth = 1.7; ctx.lineCap = "round";
    const shut = f.curl > 0.7 && f.eye === "open" ? "happy" : f.eye;
    if (shut === "open") {
      ctx.beginPath(); ctx.arc(ex, ey, 3.1 * big, 0, Math.PI * 2); ctx.fillStyle = pelt.key; ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 1, ey - 1.1, 1.15 * big, 0, Math.PI * 2); ctx.fillStyle = pelt.belly; ctx.fill();
    } else if (shut === "wince") {
      ctx.beginPath(); ctx.moveTo(ex - 2.4, ey - 2.4); ctx.lineTo(ex + 1.8, ey); ctx.lineTo(ex - 2.4, ey + 2.4); ctx.stroke();
    } else {
      const up = shut === "happy" ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(ex - 3.2 * big, ey - up * 0.8); ctx.quadraticCurveTo(ex, ey + up * 3.8 * big, ex + 3.2 * big, ey - up * 0.8); ctx.stroke();
    }
    ctx.lineCap = "butt"; ctx.restore();
  }

  /** All that shows of a rolled-up pangolin: one shut eye and a nose, deep in the ball. */
  function tuckedFace(ctx: Ctx, f: Figure, pelt: Pelt): void {
    ctx.beginPath(); ctx.moveTo(8.2, 1); ctx.arc(-0.8, 1, 9, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = pelt.belly; ctx.fill();
    ctx.strokeStyle = pelt.key; ctx.lineCap = "round"; ctx.lineWidth = 2;
    ctx.beginPath();
    if (f.eye === "wince") { ctx.moveTo(-4.6, -3); ctx.lineTo(-0.6, -0.8); ctx.lineTo(-4.6, 1.4); }
    else { ctx.moveTo(-5.4, -1.4); ctx.quadraticCurveTo(-2.6, 2.6, 0.6, -1); }
    ctx.stroke(); ctx.lineCap = "butt";
    ctx.beginPath(); ctx.moveTo(2.4, 3.4); ctx.lineTo(6.4, 2.4); ctx.lineTo(6.8, 6.4); ctx.lineTo(3.4, 7); ctx.closePath(); ctx.fillStyle = pelt.key; ctx.fill();
  }

  return {
    draw(ctx, f, pelt, line) {
      bendSpine(s, f);
      ctx.save(); enter(ctx, f);
      ctx.lineJoin = "round";
      ctx.beginPath(); trace(ctx, f);
      ctx.strokeStyle = line.key; ctx.lineWidth = line.width * 4; ctx.stroke();
      ctx.strokeStyle = line.paper; ctx.lineWidth = line.width * 2; ctx.stroke();

      const core = coreOf(f);
      if (core > 1) { ctx.beginPath(); hollow(ctx, core + 1, f); ctx.fillStyle = pelt.key; ctx.fill(); }
      ctx.strokeStyle = pelt.key; ctx.lineWidth = 1.2;
      for (const leg of LEGS) {
        if (!leg.far) continue;
        const toes = poseLeg(f, leg); if (toes === null) continue;
        ctx.beginPath(); legShape(ctx, leg, toes); claws(ctx, leg, toes); ctx.fillStyle = pelt.key; ctx.fill();
      }
      const root = Math.round(TAIL_ROOT * (SAMPLES - 1));
      const bp = TAIL_ROOT / BODY_COLUMNS, tp = (1 - TAIL_ROOT) / TAIL_COLUMNS;
      // Rolled up, the tail wraps over everything; stretched out, the rump overlaps its root.
      const wrapped = f.curl > 0.55, dozing = f.sleep >= 0.5 && !wrapped;
      const tail = () => {
        ctx.beginPath(); trunk(ctx, root - 4, SAMPLES - 1, 0); ctx.fillStyle = pelt.scale; ctx.fill();
        // Only its two long edges are inked: a line across the root would look like a cut-off end.
        ctx.beginPath(); edges(ctx, root + 2, SAMPLES - 1); ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 1.15;
        plates(ctx, pelt, TAIL_ROWS, TAIL_ROOT, tp, TAIL_COLUMNS - 1, wrapped || dozing ? -1 : 0, f.whirl);
      };
      if (!wrapped && !dozing) tail();
      if (f.curl > 0.82) tuckedFace(ctx, f, pelt); else if (!dozing) face(ctx, f, pelt);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); trunk(ctx, 0, root - 2, 0); ctx.fillStyle = pelt.belly; ctx.fill();
      ctx.beginPath(); edges(ctx, 0, root - 2); ctx.stroke();
      for (const leg of LEGS) {
        if (leg.far) continue;
        const toes = poseLeg(f, leg); if (toes === null) continue;
        ctx.beginPath(); legShape(ctx, leg, toes); ctx.fillStyle = pelt.belly; ctx.fill(); ctx.stroke();
        ctx.beginPath(); claws(ctx, leg, toes); ctx.fillStyle = pelt.key; ctx.fill();
      }
      ctx.lineWidth = 1.15;
      plates(ctx, pelt, f.side < 0 && !wrapped ? FLOAT_ROWS : BODY_ROWS, 0, bp, BODY_COLUMNS - 1, 0, f.whirl);
      if (wrapped || dozing) tail();
      // Asleep, the chin rests on the tail instead of under it.
      if (dozing) { face(ctx, f, pelt); ctx.lineWidth = 1.15; plates(ctx, pelt, BODY_ROWS, 0, bp, 1, 0, 0); }
      ctx.restore();
    },
    silhouette(ctx, f, each) { bendSpine(s, f); ctx.save(); enter(ctx, f); trace(ctx, f, () => ctx.beginPath(), each); ctx.restore(); },
    inside(ctx, f) {
      bendSpine(s, f); ctx.save(); enter(ctx, f); ctx.beginPath();
      if (f.curl > 0.6) for (let i = 6; i < SAMPLES; i++) { const g = s.depth[i]!, x = s.x[i]! + s.nx[i]! * g, y = s.y[i]! + s.ny[i]! * g; if (i === 6) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      if (f.curl > 0.82) { ctx.moveTo(-5.4, -1.4); ctx.quadraticCurveTo(-2.6, 2.6, 0.6, -1); }
      else { atHead(ctx, f); ctx.moveTo(5.2, -1.2); ctx.quadraticCurveTo(8.4, 3.4, 11.6, -1.2); }
      ctx.restore();
    },
    mouth(f) {
      bendSpine(s, f);
      const k = headScale(f) * 22, x = s.neckX + Math.cos(s.neckAngle) * k, y = (s.neckY + Math.sin(s.neckAngle) * k) * f.side;
      const cos = Math.cos(f.turn + f.tilt), sin = Math.sin(f.turn + f.tilt);
      return { x: x * cos - y * sin, y: x * sin + y * cos - FLOOR + f.sink };
    },
  };
}
