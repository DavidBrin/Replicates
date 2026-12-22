/**
 * Screen transitions (SPEC §8.6, lane 02 §2 row 7), drawn over the scene on
 * the 8×8 tile grid with no alpha. `t` runs 0 → 1 and the shell swaps scenes
 * at 0.5, so every transition covers the screen fully at the midpoint.
 *
 * - `bubbles`: a curtain of bubbles rises from the floor, then lifts away.
 * - `wipe`: the tide — a wavy front sweeps in from the right, then recedes
 *   to the left.
 * - `flash`: palette steps up to white and back, as an ordered dither.
 *
 * With reduced effects every transition is a 4-step palette fade to the abyss
 * colour (SPEC §8.7) — every colour on screen steps darker together — and
 * nothing flashes.
 */
import { drawSprite } from "./atlas";
import { ABYSS, SURFACE, WHITE, fadeHex } from "./palette";
import { blit, createBuffer, hash2, onCacheReset, rect, setPx, toSurface, type Surface } from "./pixels";
import { SCREEN_H, SCREEN_W, TILE_PX, type Transition } from "./scene";

const COLS = Math.ceil(SCREEN_W / TILE_PX);
const ROWS = Math.ceil(SCREEN_H / TILE_PX);

/** How much of the screen is covered: 0 → 1 → 0 over the transition. */
export function coverage(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? c * 2 : (1 - c) * 2;
}

/* ------------------------------------------------------------ dither --- */

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

const ditherCache = new Map<string, Surface>();
onCacheReset(() => ditherCache.clear());

/** An 8×8 tile covered at `level`/4 density in `colour`. */
function ditherTile(colour: string, level: number): Surface {
  const key = `${colour}|${level}`;
  let s = ditherCache.get(key);
  if (!s) {
    const buf = createBuffer(TILE_PX, TILE_PX);
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        if ((BAYER[y % 4] as readonly number[])[x % 4] as number < level * 4) setPx(buf, x, y, colour);
      }
    }
    s = toSurface(buf);
    ditherCache.set(key, s);
  }
  return s;
}

/** Cover the whole screen at one of four palette steps (1..4); 0 draws nothing. */
export function drawFadeStep(ctx: CanvasRenderingContext2D, colour: string, level: number): void {
  const l = Math.max(0, Math.min(4, Math.round(level)));
  if (l === 0) return;
  if (l === 4) {
    rect(ctx, 0, 0, SCREEN_W, SCREEN_H, colour);
    return;
  }
  const tile = ditherTile(colour, l);
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) blit(ctx, tile, tx * TILE_PX, ty * TILE_PX);
}

/**
 * A palette fade (SPEC §8.7): every pixel already on the canvas stepped
 * `level` quarters toward `colour` and snapped back onto the lattice, the way
 * a handheld fades by rewriting its palettes. Needs the canvas's pixels; a
 * context without `getImageData` gets the dithered step instead.
 */
export function drawPaletteFade(ctx: CanvasRenderingContext2D, colour: string, level: number): void {
  const l = Math.max(0, Math.min(4, Math.round(level)));
  if (l === 0) return;
  const canvas = ctx.canvas as { width: number; height: number } | undefined;
  if (l === 4 || typeof ctx.getImageData !== "function" || !canvas) {
    drawFadeStep(ctx, colour, l);
    return;
  }
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const cache = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) {
    const key = ((data[i] as number) << 16) | ((data[i + 1] as number) << 8) | (data[i + 2] as number);
    let out = cache.get(key);
    if (out === undefined) {
      out = Number.parseInt(fadeHex(`#${key.toString(16).padStart(6, "0")}`, colour, l).slice(1), 16);
      cache.set(key, out);
    }
    data[i] = (out >> 16) & 255;
    data[i + 1] = (out >> 8) & 255;
    data[i + 2] = out & 255;
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

/* ------------------------------------------------------------- draw --- */

export function drawTransition(ctx: CanvasRenderingContext2D, tr: Transition, reduceEffects: boolean): void {
  const c = coverage(tr.t);
  if (c <= 0) return;
  if (reduceEffects) {
    drawPaletteFade(ctx, ABYSS, Math.round(c * 4));
    return;
  }
  switch (tr.kind) {
    case "flash":
      drawFadeStep(ctx, WHITE, Math.round(c * 4));
      return;
    case "wipe":
    case "bubbles":
      // At the midpoint the scenes swap under a fully covered screen.
      if (c >= 1) rect(ctx, 0, 0, SCREEN_W, SCREEN_H, ABYSS);
      else if (tr.kind === "wipe") drawTide(ctx, tr.t);
      else drawBubbleCurtain(ctx, tr.t);
      return;
  }
}

/** The tide: covered columns are those right of a wavy front. */
function drawTide(ctx: CanvasRenderingContext2D, t: number): void {
  const incoming = t < 0.5;
  const c = coverage(t);
  for (let ty = 0; ty < ROWS; ty++) {
    const wave = Math.round(Math.sin(ty * 0.9 + t * 12) * 1.5);
    // Coming in, the front runs right → left; going out, the water drains off to the left.
    const front = incoming ? (COLS + 2) * (1 - c) + wave - 1 : (COLS + 2) * c + wave - 1;
    for (let tx = 0; tx < COLS; tx++) {
      const covered = incoming ? tx >= front : tx <= front;
      const edge = incoming ? tx >= front - 1 && tx < front : tx > front && tx <= front + 1;
      if (covered) rect(ctx, tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX, ABYSS);
      else if (edge) {
        rect(ctx, tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX, SURFACE.deep);
        rect(ctx, tx * TILE_PX + (incoming ? 5 : 0), ty * TILE_PX, 3, TILE_PX, SURFACE.foam);
      }
    }
  }
}

/** The bubble curtain: rows below a jittered rising line are covered. */
function drawBubbleCurtain(ctx: CanvasRenderingContext2D, t: number): void {
  const rising = t < 0.5;
  const c = coverage(t);
  for (let tx = 0; tx < COLS; tx++) {
    const jitter = hash2(tx, 0, 5) * 3;
    const line = rising ? (ROWS + 4) * (1 - c) + jitter - 2 : (ROWS + 4) * c + jitter - 2 - 4;
    for (let ty = 0; ty < ROWS; ty++) {
      const covered = rising ? ty >= line : ty <= line;
      if (covered) rect(ctx, tx * TILE_PX, ty * TILE_PX, TILE_PX, TILE_PX, ABYSS);
      else if (rising ? ty >= line - 2 : ty <= line + 2) {
        const size = Math.floor(hash2(tx, ty, 9) * 3);
        drawSprite(ctx, { kind: "decorBubble", frame: size }, tx * TILE_PX + 1, ty * TILE_PX + 1);
      }
    }
  }
}
