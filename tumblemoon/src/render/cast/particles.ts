import type { Rng } from "../../engine/prng.ts";
import type { Inks } from "../inks.ts";
import { gouge } from "../carve.ts";

/** Kinds: a curled lino shaving, a straight nick, a drop, a lump of dust, a long thin speed line. */
export const SHAVING = 0, NICK = 1, DROP = 2, DUST = 3, LINE = 4;
export const PARTICLE_CAP = 220;

/** Which ink a particle is printed in, so a whole ink can go down in one fill. */
const INKS = ["hillCut", "paper", "hill", "accent", "waterCut", "hillDeep"] as const satisfies readonly (keyof Inks)[];
export type ParticleInk = (typeof INKS)[number];

export interface Spawn { kind: number; ink: ParticleInk; x: number; y: number; vx: number; vy: number; size: number; life: number; gravity: number; angle?: number }

export interface Particles {
  readonly live: number;
  clear(): void;
  spawn(s: Spawn): void;
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D, inks: Inks, zoom: number): void;
}

/** A fixed pool in flat arrays. When it is full the oldest slot is reused, so a burst never fails to show. */
export function createParticles(rng: Rng): Particles {
  const n = PARTICLE_CAP, make = () => new Float32Array(n);
  const x = make(), y = make(), vx = make(), vy = make(), angle = make(), turn = make(), size = make(), left = make(), life = make(), gravity = make(), sweep = make(), floor = make();
  const kind = new Uint8Array(n), ink = new Uint8Array(n);
  let next = 0, live = 0;

  /** A sliver that thickens in the middle and winds in on itself, as lino does off the gouge. */
  function shaving(ctx: CanvasRenderingContext2D, i: number, r: number): void {
    const STEPS = 11, total = sweep[i]!, a0 = angle[i]!, cx = x[i]!, cy = y[i]!;
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k <= STEPS; k++) {
      const t = (pass ? STEPS - k : k) / STEPS, a = a0 + total * t;
      const rr = r * (0.34 + 0.72 * t) + (pass ? -1 : 1) * r * 0.2 * Math.sin(Math.PI * t ** 0.8);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.86;
      if (!pass && !k) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  return {
    get live() { return live; },
    clear() { left.fill(0); live = 0; next = 0; },
    spawn(s) {
      let i = next;
      for (let k = 0; k < n && left[i]! > 0; k++) i = (i + 1) % n;
      if (left[i]! > 0) i = next; else live++;
      next = (i + 1) % n;
      x[i] = s.x; y[i] = s.y; vx[i] = s.vx; vy[i] = s.vy; size[i] = s.size; left[i] = life[i] = s.life; gravity[i] = s.gravity; floor[i] = s.y + 9;
      kind[i] = s.kind; ink[i] = INKS.indexOf(s.ink);
      angle[i] = s.angle ?? rng.range(0, 6.28); turn[i] = s.angle === undefined ? rng.range(-9, 9) : 0; sweep[i] = rng.range(4.4, 7) * (rng.chance(0.5) ? 1 : -1);
    },
    update(dt) {
      if (live === 0) return;
      live = 0;
      for (let i = 0; i < n; i++) {
        if (left[i]! <= 0) continue;
        left[i] = left[i]! - dt; if (left[i]! <= 0) continue;
        live++;
        // Shavings weigh nothing: they shoot off, then hang and tumble.
        const drag = Math.exp(-(kind[i] === SHAVING ? 2.6 : kind[i] === DUST ? 4.5 : 0.8) * dt);
        vx[i] = vx[i]! * drag; vy[i] = vy[i]! * drag + gravity[i]! * dt;
        x[i] = x[i]! + vx[i]! * dt; y[i] = y[i]! + vy[i]! * dt; angle[i] = angle[i]! + turn[i]! * drag * dt;
        // Water that has fallen back is gone, not sliding down the inside of a hill.
        if (kind[i] === DROP && vy[i]! > 0 && y[i]! > floor[i]!) { left[i] = 0; live--; }
      }
    },
    draw(ctx, inks, zoom) {
      if (live === 0) return;
      // They end by getting smaller, never by fading: ink is there or it is not.
      const grow = Math.max(1, 0.8 / zoom);
      ctx.lineJoin = "round"; ctx.strokeStyle = inks.key; ctx.lineWidth = Math.max(1.6, 1.8 / zoom);
      for (let b = 0; b < INKS.length; b++) {
        let any = false;
        for (let i = 0; i < n; i++) {
          if (left[i]! <= 0 || ink[i] !== b) continue;
          if (!any) { ctx.beginPath(); any = true; }
          const t = left[i]! / life[i]!, r = size[i]! * grow * Math.min(1, t * 2.6);
          if (kind[i] === SHAVING) shaving(ctx, i, r);
          else if (kind[i] === NICK || kind[i] === LINE) { const c = Math.cos(angle[i]!) * r, s = Math.sin(angle[i]!) * r; gouge(ctx, x[i]! - c, y[i]! - s, x[i]! + c, y[i]! + s, r * (kind[i] === LINE ? 0.13 : 0.42)); }
          else if (kind[i] === DROP) { const v = Math.hypot(vx[i]!, vy[i]!) || 1, c = (vx[i]! / v) * r * 1.5, s = (vy[i]! / v) * r * 1.5; gouge(ctx, x[i]! - c, y[i]! - s, x[i]! + c, y[i]! + s, r * 1.1, 0, 0.66); }
          else { const a = angle[i]!; for (let k = 0; k < 6; k++) { const u = a + k * 1.047, rr = r * (k % 2 ? 0.82 : 1.06), px = x[i]! + Math.cos(u) * rr, py = y[i]! + Math.sin(u) * rr * 0.8; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); }
        }
        if (any) { ctx.stroke(); ctx.fillStyle = inks[INKS[b]!]; ctx.fill(); }
      }
    },
  };
}
