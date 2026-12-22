/**
 * A fake 2D context that rasterises what the renderer draws into a grid of
 * hexes — for tests (jsdom has no canvas) and for checking pixels. It
 * implements only what `src/render` uses: `fillStyle` + `fillRect`,
 * `clearRect`, `drawImage` (3- and 9-argument forms, nearest-neighbour),
 * `getImageData`/`putImageData` (the reduced-effects palette fade), and
 * `save`/`restore`/`imageSmoothingEnabled` as no-ops. Anything else the
 * renderer starts calling will throw, which is the point: the renderer's
 * canvas surface stays small and testable.
 */
import type { CanvasFactory } from "../pixels";

export class RasterContext {
  readonly width: number;
  readonly height: number;
  readonly pixels: (string | null)[];
  fillStyle: string | CanvasGradient | CanvasPattern = "";
  imageSmoothingEnabled = true;
  /** Every call by name, in order (the "recording" half of the fake). */
  readonly calls: string[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = new Array<string | null>(width * height).fill(null);
  }

  get canvas(): RasterCanvas {
    return new RasterCanvas(this);
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    this.calls.push("fillRect");
    if (typeof this.fillStyle !== "string") throw new Error("RasterContext: only colour fills");
    const colour = this.fillStyle.toLowerCase();
    if (![x, y, w, h].every(Number.isFinite)) throw new Error(`RasterContext: bad rect ${x},${y},${w},${h}`);
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.pixels[yy * this.width + xx] = colour;
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    this.calls.push("clearRect");
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.pixels[yy * this.width + xx] = null;
  }

  drawImage(source: unknown, ...args: number[]): void {
    this.calls.push("drawImage");
    if (!(source instanceof RasterCanvas)) throw new Error("RasterContext: drawImage needs a RasterCanvas");
    const src = source.ctx;
    let sx = 0;
    let sy = 0;
    let sw = src.width;
    let sh = src.height;
    let dx: number;
    let dy: number;
    let dw = sw;
    let dh = sh;
    if (args.length === 2) {
      [dx, dy] = args as [number, number];
    } else if (args.length === 4) {
      [dx, dy, dw, dh] = args as [number, number, number, number];
    } else if (args.length === 8) {
      [sx, sy, sw, sh, dx, dy, dw, dh] = args as [number, number, number, number, number, number, number, number];
    } else {
      throw new Error(`RasterContext: drawImage with ${args.length} numbers`);
    }
    if (![sx, sy, sw, sh, dx, dy, dw, dh].every(Number.isFinite)) throw new Error("RasterContext: bad drawImage");
    for (let y = 0; y < dh; y++) {
      const ty = Math.round(dy) + y;
      if (ty < 0 || ty >= this.height) continue;
      const py = sy + Math.floor((y * sh) / dh);
      for (let x = 0; x < dw; x++) {
        const tx = Math.round(dx) + x;
        if (tx < 0 || tx >= this.width) continue;
        const px = sx + Math.floor((x * sw) / dw);
        const c = src.pixels[py * src.width + px];
        if (c) this.pixels[ty * this.width + tx] = c;
      }
    }
  }

  save(): void {
    this.calls.push("save");
  }

  restore(): void {
    this.calls.push("restore");
  }

  /** The pixels as RGBA bytes (transparent where nothing is drawn), for palette fades. */
  getImageData(sx: number, sy: number, sw: number, sh: number): { data: Uint8ClampedArray; width: number; height: number } {
    this.calls.push("getImageData");
    const data = new Uint8ClampedArray(sw * sh * 4);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const c = this.getPixel(sx + x, sy + y);
        if (!c) continue;
        const n = Number.parseInt(c.slice(1), 16);
        const o = (y * sw + x) * 4;
        data[o] = (n >> 16) & 255;
        data[o + 1] = (n >> 8) & 255;
        data[o + 2] = n & 255;
        data[o + 3] = 255;
      }
    }
    return { data, width: sw, height: sh };
  }

  putImageData(image: { data: Uint8ClampedArray; width: number; height: number }, dx: number, dy: number): void {
    this.calls.push("putImageData");
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const o = (y * image.width + x) * 4;
        const tx = dx + x;
        const ty = dy + y;
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) continue;
        const rgb = ((image.data[o] as number) << 16) | ((image.data[o + 1] as number) << 8) | (image.data[o + 2] as number);
        this.pixels[ty * this.width + tx] = image.data[o + 3] ? `#${rgb.toString(16).padStart(6, "0")}` : null;
      }
    }
  }

  getPixel(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return null;
    return this.pixels[y * this.width + x] ?? null;
  }

  /** As the renderer's parameter type. */
  asContext(): CanvasRenderingContext2D {
    return this as unknown as CanvasRenderingContext2D;
  }
}

/** The "canvas" a RasterContext stands in for; drawImage accepts it. */
export class RasterCanvas {
  constructor(readonly ctx: RasterContext) {}
  get width(): number {
    return this.ctx.width;
  }
  get height(): number {
    return this.ctx.height;
  }
}

/** A canvas factory whose canvases are RasterContexts. */
export const rasterFactory: CanvasFactory = (w, h) => {
  const ctx = new RasterContext(w, h);
  return { canvas: new RasterCanvas(ctx) as unknown as CanvasImageSource, ctx: ctx.asContext() };
};

/** A canvas factory that refuses, so every surface falls back to fillRect runs. */
export const noCanvasFactory: CanvasFactory = () => null;
