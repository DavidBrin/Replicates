import type { Dew, Firefly } from "../../engine/terrain.ts";
import type { Inks } from "../inks.ts";
import { gouge } from "../carve.ts";
import type { Painting } from "../types.ts";

/** Smallest a firefly may be drawn, halo included, in screen pixels. */
const FIREFLY_FLOOR = 16;
const SPIKES = 7;

export interface Pickups { draw(p: Painting, inks: Inks): void }

export function createPickups(): Pickups {
  /** Cut once, on first use: tests and servers have no Path2D. */
  let art: { halo: [Path2D, Path2D]; body: Path2D; head: Path2D; wings: Path2D; shade: Path2D } | null = null;
  function cut() {
    const halo = [0, 1].map((beat) => {
      const path = new Path2D();
      for (let i = 0; i < SPIKES; i++) {
        // Only round the lit tail, and never through the wings.
        const a = -0.55 + (i / (SPIKES - 1)) * 3.5, far = (i + beat) % 2 ? 18 : 15;
        gouge(path, -1 + Math.cos(a) * 11.6, 2 + Math.sin(a) * 11.6, -1 + Math.cos(a) * far, 2 + Math.sin(a) * far, 2, 0, 0.3);
      }
      return path;
    }) as [Path2D, Path2D];
    // An insect seen from the side, climbing: a fat lit tail, a small dark head with feelers, two raised wings.
    const body = new Path2D();
    body.moveTo(3.6, -3.4); body.quadraticCurveTo(5.4, 2.6, 0.6, 6.6); body.quadraticCurveTo(-4.4, 8.6, -6.4, 4.4); body.quadraticCurveTo(-6.8, -0.8, -1.4, -4.2); body.closePath();
    const head = new Path2D();
    head.moveTo(-1.8, -4.4); head.lineTo(0.4, -8); head.lineTo(4.4, -8); head.lineTo(6, -4.6); head.lineTo(3.8, -2.2); head.closePath();
    gouge(head, 3, -7, 9.6, -10.4, 1.1, -1.6, 0.4); gouge(head, 2, -7.4, 4.8, -13, 1.1, -1.2, 0.4);
    const wings = new Path2D();
    gouge(wings, 0.4, -4, -12, -10.6, 5, 1.5, 0.62); gouge(wings, -0.6, -2.6, -13.4, -2.4, 4, 1, 0.6);
    const shade = new Path2D(); gouge(shade, -4.6, 0.2, 2.8, 2.6, 1.1, 0.8);
    return { halo, body, head, wings, shade };
  }

  function firefly(p: Painting, inks: Inks, f: Firefly, k: number, line: number): void {
    const { ctx } = p, { time, reducedMotion } = p.view;
    if (!art) art = cut();
    const own = f.id * 1.7, calm = reducedMotion ? 0.3 : 1;
    ctx.save();
    ctx.translate(f.x + Math.sin(time * 1.3 + own) * 2.4 * calm, f.y + Math.sin(time * 2.1 + own) * 3.4 * calm);
    ctx.rotate(Math.sin(time * 1.7 + own) * 0.16 * calm); ctx.scale(k, k);
    const halo = art.halo[reducedMotion ? 0 : (Math.floor(time * 2.5 + own) & 1) as 0 | 1];
    ctx.lineJoin = "round"; ctx.strokeStyle = inks.key;
    ctx.lineWidth = line * 1.5; ctx.stroke(halo);
    ctx.lineWidth = line * 3.6; ctx.stroke(art.body); ctx.stroke(art.head); ctx.stroke(art.wings);
    ctx.fillStyle = inks.accent; ctx.fill(halo);
    ctx.strokeStyle = inks.paper; ctx.lineWidth = line * 1.7; ctx.stroke(art.body); ctx.stroke(art.head);
    ctx.fillStyle = inks.paper; ctx.fill(art.wings);
    ctx.fillStyle = inks.accent; ctx.fill(art.body);
    ctx.fillStyle = inks.key; ctx.fill(art.shade); ctx.fill(art.head);
    ctx.restore();
  }

  /** Beads across the trough: sizes and places by hand, biggest in the middle. */
  const BEADS: readonly (readonly [at: number, lift: number, r: number])[] = [[-0.46, 0, 4], [-0.3, 0, 6.4], [-0.1, 0, 9], [0.13, 0, 7.6], [0.31, 0, 5.4], [0.46, 0, 3.6], [0.02, 12, 5]];
  function dew(p: Painting, inks: Inks, d: Dew, line: number): void {
    const { ctx } = p, { terrain } = p.view.run, { time, reducedMotion } = p.view;
    ctx.lineJoin = "round";
    const pass = (grow: number) => {
      ctx.beginPath();
      BEADS.forEach(([at, lift, r], i) => {
        const x = d.x + at * d.width, wob = reducedMotion ? 0 : Math.sin(time * 3 + i * 1.9 + d.id) * 0.5, y = terrain.height(x) - lift - r * 0.72;
        ctx.moveTo(x + r + grow, y); ctx.ellipse(x, y, r + grow + wob * 0.4, r + grow - wob * 0.5, 0, 0, Math.PI * 2);
      });
    };
    pass(line * 2); ctx.fillStyle = inks.key; ctx.fill();
    pass(line); ctx.fillStyle = inks.paper; ctx.fill();
    pass(0); ctx.fillStyle = inks.waterCut; ctx.fill();
    ctx.beginPath();
    BEADS.forEach(([at, lift, r]) => { const x = d.x + at * d.width, y = terrain.height(x) - lift - r * 0.72; gouge(ctx, x - r * 0.1, y - r * 0.62, x + r * 0.66, y + r * 0.02, r * 0.34, -r * 0.18); });
    ctx.fillStyle = inks.paper; ctx.fill();
    // Two glints that come and go say "good".
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const s = reducedMotion ? 4 : 6.5 * Math.max(0, Math.sin(time * 2.4 + i * 2.1 + d.id)), x = d.x + (i - 1) * 27, y = d.y - 25 - (i & 1) * 9;
      if (s > 1.5) { gouge(ctx, x - s, y, x + s, y, s * 0.3, 0, 0.5); gouge(ctx, x, y - s * 1.3, x, y + s * 1.3, s * 0.3, 0, 0.5); }
    }
    ctx.strokeStyle = inks.key; ctx.lineWidth = line * 1.5; ctx.stroke(); ctx.fillStyle = inks.paper; ctx.fill();
  }

  return {
    draw(p, inks) {
      const { terrain, taken } = p.view.run, zoom = p.camera.zoom;
      const line = Math.max(1.7, 1.7 / zoom), k = Math.max(1, FIREFLY_FLOOR / (30 * zoom));
      for (let land = terrain.landAt(p.left); land.x0 < p.right; land = terrain.land(land.index + 1)) {
        for (const d of land.dew) if (d.x > p.left - 60 && d.x < p.right + 60 && !taken.has(d.id)) dew(p, inks, d, line);
        for (const f of land.fireflies) if (f.x > p.left - 24 && f.x < p.right + 24 && f.y > p.top - 24 && f.y < p.bottom + 24 && !taken.has(f.id)) firefly(p, inks, f, k, line / k);
      }
    },
  };
}
