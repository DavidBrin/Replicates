/**
 * The pixel layer under every painter (SPEC §8.2, §10).
 *
 * Art is painted into a plain `PixelBuffer` (a grid of palette hexes, null
 * for transparent) with no canvas involved, so painters are pure and tests
 * can inspect every pixel. A buffer becomes a `Surface` once: an offscreen
 * canvas when the environment has one, otherwise a list of horizontal runs
 * that is replayed with `fillRect`. The canvas factory is injectable so
 * tests (jsdom has no canvas) and the server build never touch a real one.
 */

/* ------------------------------------------------------------- buffers --- */

export interface PixelBuffer {
  readonly w: number;
  readonly h: number;
  /** Row-major hexes; null is transparent. */
  readonly data: (string | null)[];
}

export function createBuffer(w: number, h: number, fill: string | null = null): PixelBuffer {
  return { w, h, data: new Array<string | null>(w * h).fill(fill) };
}

export function setPx(buf: PixelBuffer, x: number, y: number, colour: string | null): void {
  if (x < 0 || y < 0 || x >= buf.w || y >= buf.h) return;
  buf.data[y * buf.w + x] = colour;
}

export function getPx(buf: PixelBuffer, x: number, y: number): string | null {
  if (x < 0 || y < 0 || x >= buf.w || y >= buf.h) return null;
  return buf.data[y * buf.w + x] ?? null;
}

export function fillBuf(buf: PixelBuffer, x: number, y: number, w: number, h: number, colour: string | null): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(buf, xx, yy, colour);
}

export interface StampOptions {
  /** Mirror left-right (the left-facing frames are generated, not stored). */
  readonly mirror?: boolean;
  /** Mirror top-bottom. */
  readonly flip?: boolean;
}

/**
 * Paint rows of characters through a legend (the house sprite format,
 * `research/00-repo-conventions.md` §2.4). `.` and unknown characters are
 * transparent; a legend entry of null erases.
 */
export function stamp(
  buf: PixelBuffer,
  rows: readonly string[],
  legend: Readonly<Record<string, string | null>>,
  x = 0,
  y = 0,
  options: StampOptions = {},
): void {
  const h = rows.length;
  rows.forEach((row, ry) => {
    const w = row.length;
    for (let rx = 0; rx < w; rx++) {
      const ch = row[rx] as string;
      if (ch === "." || !(ch in legend)) continue;
      const px = options.mirror ? w - 1 - rx : rx;
      const py = options.flip ? h - 1 - ry : ry;
      setPx(buf, x + px, y + py, legend[ch] ?? null);
    }
  });
}

/** Every distinct visible colour in a buffer. */
export function coloursOf(buf: PixelBuffer): Set<string> {
  const set = new Set<string>();
  for (const c of buf.data) if (c !== null) set.add(c);
  return set;
}

/** A copy with every colour passed through `map` (palette swaps). */
export function recolour(buf: PixelBuffer, map: (c: string) => string | null): PixelBuffer {
  return { w: buf.w, h: buf.h, data: buf.data.map((c) => (c === null ? null : map(c))) };
}

/* ------------------------------------------------------------ surfaces --- */

interface Run {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly c: string;
}

export interface Surface {
  readonly w: number;
  readonly h: number;
  /** The rasterised pixels, or null where no canvas exists (tests, SSR). */
  readonly canvas: CanvasImageSource | null;
  /** The same pixels as fillRect runs, replayed when there is no canvas. */
  readonly runs: readonly Run[];
}

/** What a canvas factory hands back: a canvas and its 2D context. */
export interface MadeCanvas {
  readonly canvas: CanvasImageSource;
  readonly ctx: CanvasRenderingContext2D;
}

export type CanvasFactory = (w: number, h: number) => MadeCanvas | null;

function defaultFactory(w: number, h: number): MadeCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D | null;
    return ctx ? { canvas, ctx } : null;
  }
  if (typeof document === "undefined") return null;
  // jsdom implements createElement("canvas") but not getContext, and logs an
  // error for every call. Treat it as "no canvas".
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return ctx ? { canvas, ctx } : null;
}

let factory: CanvasFactory = defaultFactory;
const cacheResets: (() => void)[] = [];

/**
 * Swap the canvas factory (tests inject a recording fake; null restores the
 * default). Every derived-pixel cache is dropped, because its surfaces were
 * made by the old factory.
 */
export function setCanvasFactory(next: CanvasFactory | null): void {
  factory = next ?? defaultFactory;
  for (const reset of cacheResets) reset();
}

/** Register a cache to be dropped when the factory changes. */
export function onCacheReset(reset: () => void): void {
  cacheResets.push(reset);
}

export function makeCanvas(w: number, h: number): MadeCanvas | null {
  return factory(w, h);
}

function runsOf(buf: PixelBuffer): Run[] {
  const runs: Run[] = [];
  for (let y = 0; y < buf.h; y++) {
    let x = 0;
    while (x < buf.w) {
      const c = buf.data[y * buf.w + x] ?? null;
      if (c === null) {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < buf.w && buf.data[y * buf.w + end] === c) end++;
      runs.push({ x, y, w: end - x, c });
      x = end;
    }
  }
  return runs;
}

export function toSurface(buf: PixelBuffer): Surface {
  const runs = runsOf(buf);
  const made = makeCanvas(buf.w, buf.h);
  if (made) {
    made.ctx.imageSmoothingEnabled = false;
    for (const r of runs) {
      made.ctx.fillStyle = r.c;
      made.ctx.fillRect(r.x, r.y, r.w, 1);
    }
  }
  return { w: buf.w, h: buf.h, canvas: made ? made.canvas : null, runs };
}

/** Draw a surface with its top-left at (x, y), optionally at an integer scale. */
export function blit(ctx: CanvasRenderingContext2D, s: Surface, x: number, y: number, scale = 1): void {
  const dx = Math.round(x);
  const dy = Math.round(y);
  if (s.canvas) {
    if (scale === 1) ctx.drawImage(s.canvas, dx, dy);
    else ctx.drawImage(s.canvas, 0, 0, s.w, s.h, dx, dy, s.w * scale, s.h * scale);
    return;
  }
  for (const r of s.runs) {
    ctx.fillStyle = r.c;
    ctx.fillRect(dx + r.x * scale, dy + r.y * scale, r.w * scale, scale);
  }
}

/* ------------------------------------------------------- direct drawing --- */

export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = colour;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** A deterministic small hash for decoration (render code never uses Math.random). */
export function hash2(a: number, b: number, salt = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(salt | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
