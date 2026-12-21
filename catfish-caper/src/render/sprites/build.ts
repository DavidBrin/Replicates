/**
 * How sprite maps become pixels (SPEC §8.3, `research/02-visual-style.md`
 * §4.6). A map is rows of characters; the legend names a palette slot per
 * character. Maps are authored as *fills* — the 1-px ink outline is added
 * automatically around the silhouette (4-neighbour, so corners round off), the
 * way lane 02's studies were drawn. Characters listed in `overlay` (whisker
 * tips, a sparkle) are stamped after the outline so they stick out past it.
 */
import { createBuffer, getPx, setPx, stamp, type PixelBuffer } from "../pixels";

export type Rows = readonly string[];

export interface MapStyle {
  /** Character → colour. `.` is always transparent. */
  readonly legend: Readonly<Record<string, string>>;
  /** The outline colour, or null for no automatic outline. */
  readonly outline: string | null;
  /** Characters painted after the outline, and not outlined themselves. */
  readonly overlay?: string;
}

export interface BuildOptions {
  readonly mirror?: boolean;
  readonly flip?: boolean;
  /** Canvas size; defaults to the map's own size. */
  readonly w?: number;
  readonly h?: number;
  /** Where the map's top-left lands in the canvas. */
  readonly x?: number;
  readonly y?: number;
}

/** Add a 1-px outline around every opaque pixel (4-neighbour). */
export function addOutline(buf: PixelBuffer, colour: string): void {
  const marks: [number, number][] = [];
  for (let y = 0; y < buf.h; y++) {
    for (let x = 0; x < buf.w; x++) {
      if (getPx(buf, x, y) !== null) continue;
      if (
        getPx(buf, x - 1, y) !== null ||
        getPx(buf, x + 1, y) !== null ||
        getPx(buf, x, y - 1) !== null ||
        getPx(buf, x, y + 1) !== null
      ) {
        marks.push([x, y]);
      }
    }
  }
  for (const [x, y] of marks) setPx(buf, x, y, colour);
}

/** Rasterise one map. */
export function buildMap(rows: Rows, style: MapStyle, options: BuildOptions = {}): PixelBuffer {
  const mapW = Math.max(...rows.map((r) => r.length));
  const buf = createBuffer(options.w ?? mapW, options.h ?? rows.length);
  const overlay = style.overlay ?? "";
  const base: Record<string, string> = {};
  const late: Record<string, string> = {};
  for (const [ch, colour] of Object.entries(style.legend)) {
    if (overlay.includes(ch)) late[ch] = colour;
    else base[ch] = colour;
  }
  const at = { mirror: options.mirror, flip: options.flip };
  stamp(buf, rows, base, options.x ?? 0, options.y ?? 0, at);
  if (style.outline) addOutline(buf, style.outline);
  if (overlay) stamp(buf, rows, late, options.x ?? 0, options.y ?? 0, at);
  return buf;
}

/** Replace some rows of a map (frame B is frame A with the tail rows redrawn). */
export function patch(rows: Rows, changes: Readonly<Record<number, string>>): Rows {
  return rows.map((row, i) => changes[i] ?? row);
}

/** Positions of every `ch` in a map (eye anchors for the dazed spiral). */
export function find(rows: Rows, ch: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === ch) out.push({ x, y });
  });
  return out;
}

/**
 * One map row authored by column: `row(16, 3, "ttt", 9, "oo")` puts "ttt" at
 * x 3..5 and "oo" at x 9..10 on a row of dots. Saves miscounting dots by eye.
 */
export function row(width: number, ...parts: (number | string)[]): string {
  const cells = new Array<string>(width).fill(".");
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const x = parts[i] as number;
    Array.from(parts[i + 1] as string).forEach((ch, j) => {
      if (x + j >= 0 && x + j < width) cells[x + j] = ch;
    });
  }
  return cells.join("");
}

/** Mirror a map left-right as text (for authoring symmetric views from one half). */
export function mirrorRows(rows: Rows): Rows {
  return rows.map((r) => Array.from(r).reverse().join(""));
}
