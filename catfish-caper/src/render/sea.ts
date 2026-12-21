/**
 * The open-sea backdrop behind the title, story, zone card and menu screens:
 * flat water with stepped light rays, an optional surface band, a sandy
 * seabed with rocks and swaying kelp, and rising bubbles. The static part is
 * painted once per zone; kelp sway and bubbles are drawn per frame.
 */
import type { ZoneId } from "@/engine";

import { drawSprite } from "./atlas";
import { SAND, SURFACE, WALLS, WATER } from "./palette";
import { paintWallBand } from "./mazeLayer";
import { blit, createBuffer, hash2, onCacheReset, rect, setPx, toSurface, type Surface } from "./pixels";
import { SCREEN_H, SCREEN_W } from "./scene";

export interface SeaOptions {
  readonly zone: ZoneId;
  /** Draw the sea surface band at the top (the title). */
  readonly surface?: boolean;
  /** Top of the sand, or null for no seabed. */
  readonly seabedY?: number | null;
  /** Rising bubbles. */
  readonly bubbles?: boolean;
  /** Freeze the motion (reduced effects). */
  readonly still?: boolean;
  /** Kelp fronds on the seabed (default on). */
  readonly kelp?: boolean;
}

const cache = new Map<string, Surface>();
onCacheReset(() => cache.clear());

function backdrop(zone: ZoneId, seabedY: number | null): Surface {
  const key = `${zone}|${seabedY ?? "-"}`;
  let s = cache.get(key);
  if (s) return s;
  const water = WATER[zone];
  const buf = createBuffer(SCREEN_W, SCREEN_H, water.lane);
  // Stepped light rays falling from the upper left: three bands that shorten with depth.
  for (let y = 0; y < SCREEN_H; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const u = (x + Math.floor(y * 0.45)) % 72;
      const depth = y / SCREEN_H;
      if (u < 7 && hash2(Math.floor((x + Math.floor(y * 0.45)) / 72), 0, 3) > depth * 1.25) setPx(buf, x, y, water.mid);
    }
  }
  // The deep: the lower water steps toward the abyss in two ordered-dither steps.
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = Math.floor(SCREEN_H * 0.7); y < SCREEN_H; y++) {
    const level = y > SCREEN_H * 0.84 ? 6 : 3;
    for (let x = 0; x < SCREEN_W; x++) if ((bayer[(y % 4) * 4 + (x % 4)] as number) < level) setPx(buf, x, y, water.abyss);
  }
  if (seabedY !== null) {
    const top = (x: number) => seabedY + Math.round(Math.sin(x / 17) * 2 + Math.sin(x / 7 + 1) * 1);
    for (let x = 0; x < SCREEN_W; x++) {
      const t = top(x);
      for (let y = t; y < SCREEN_H; y++) {
        let c: string = SAND.base;
        if (y === t) c = SAND.dark;
        else if (y === t + 1) c = SAND.light;
        else if (hash2(x, y, 7) < 0.08) c = SAND.shade;
        else if (hash2(x, y, 8) < 0.04) c = SAND.light;
        setPx(buf, x, y, c);
      }
    }
    // A few rocks in the zone's wall colours.
    const walls = WALLS[zone];
    for (let i = 0; i < 5; i++) {
      const rx = Math.floor(hash2(i, 1, 11) * (SCREEN_W - 20)) + 4;
      const rw = 6 + Math.floor(hash2(i, 2, 11) * 10);
      const rh = 3 + Math.floor(hash2(i, 3, 11) * 4);
      const base = top(rx + rw / 2);
      for (let y = 0; y < rh; y++) {
        const inset = Math.max(0, rh - y - (rh - 2)) + (y === 0 ? 1 : 0);
        for (let x = inset; x < rw - inset; x++) {
          const edge = y === 0 || x === inset || x === rw - inset - 1;
          setPx(buf, rx + x, base - rh + y + 1, edge ? walls.dark : y === 1 ? walls.light : walls.base);
        }
      }
    }
  }
  s = toSurface(buf);
  cache.set(key, s);
  return s;
}

/** Kelp fronds rooted in the sand: a 3-frame sway, A, A, B, C every 20 frames (lane 02 §2 row 2). */
function drawKelp(ctx: CanvasRenderingContext2D, seabedY: number, frame: number): void {
  const step = [0, 0, 1, 2][Math.floor(frame / 20) % 4] as number;
  const sway = [0, 1, -1][step] as number;
  const kelp = WALLS.kelp;
  const roots = [10, 24, 190, 205];
  roots.forEach((rx, i) => {
    const h = 26 + Math.floor(hash2(i, 0, 13) * 22);
    for (let y = 0; y < h; y++) {
      const bend = Math.round(Math.sin((y + i * 5) / 5) * 1.5 + (sway * y) / h);
      const x = rx + bend;
      const yy = seabedY - y + 1;
      rect(ctx, x - 1, yy, 1, 1, kelp.dark);
      rect(ctx, x, yy, 2, 1, y % 6 < 3 ? kelp.base : kelp.light);
      rect(ctx, x + 2, yy, 1, 1, kelp.dark);
      if (y % 7 === 3) rect(ctx, x + (i % 2 === 0 ? 3 : -3), yy, 2, 2, kelp.light);
    }
  });
}

function drawSurface(ctx: CanvasRenderingContext2D, frame: number): void {
  rect(ctx, 0, 0, SCREEN_W, 4, SURFACE.deep);
  const shift = Math.floor(frame / 10);
  for (let x = 0; x < SCREEN_W; x++) {
    const h = 4 + Math.round(Math.sin((x + shift) / 6) * 1.5 + 1);
    rect(ctx, x, 0, 1, h, SURFACE.mid);
    rect(ctx, x, h, 1, 1, SURFACE.light);
    if ((x + shift) % 12 < 3) rect(ctx, x, h - 1, 1, 1, SURFACE.foam);
  }
}

function drawBubbles(ctx: CanvasRenderingContext2D, frame: number, floor: number): void {
  for (let i = 0; i < 9; i++) {
    const speed = 0.25 + hash2(i, 0, 17) * 0.35;
    const span = floor + 16;
    const y = floor - ((frame * speed + hash2(i, 1, 17) * span) % span);
    const x = Math.floor(hash2(i, 2, 17) * (SCREEN_W - 16)) + 8 + Math.round(Math.sin((frame + i * 30) / 14));
    const size = Math.floor(hash2(i, 3, 17) * 3);
    drawSprite(ctx, { kind: "decorBubble", frame: size }, x, Math.round(y));
  }
}

export function drawSea(ctx: CanvasRenderingContext2D, frame: number, options: SeaOptions): void {
  const seabedY = options.seabedY ?? null;
  const f = options.still ? 0 : frame;
  blit(ctx, backdrop(options.zone, seabedY), 0, 0);
  if (options.surface) drawSurface(ctx, f);
  if (seabedY !== null && options.kelp !== false) drawKelp(ctx, seabedY, f);
  if (options.bubbles) drawBubbles(ctx, f, seabedY ?? SCREEN_H);
}

/** A strip of a zone's wall texture (the zone card's top and bottom edges). */
export function wallStrip(zone: ZoneId, h: number, open: "top" | "bottom"): Surface {
  const key = `strip|${zone}|${h}|${open}`;
  let s = cache.get(key);
  if (!s) {
    s = toSurface(paintWallBand(zone, SCREEN_W, h, open));
    cache.set(key, s);
  }
  return s;
}
