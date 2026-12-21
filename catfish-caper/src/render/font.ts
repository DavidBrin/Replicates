/**
 * The bitmap font (SPEC §8.5): our own 5×7 glyphs in 8×8 cells, drawn from
 * code and never through `fillText` (which anti-aliases). The letter data is
 * lane 02 §5.3's hand-drawn set; the symbols below it were drawn for this
 * project. Lower case is drawn as upper case.
 *
 * Also here: a 3×5 digit set for score popups, which must fit over a 16 px
 * actor.
 */
import { createBuffer, onCacheReset, stamp, toSurface, blit, type Surface } from "./pixels";

export const CELL = 8;
export const GLYPH_W = 5;
export const GLYPH_H = 7;

/** `#` on, `.` off; 7 rows of 5 joined by `/`. */
const GLYPHS: Readonly<Record<string, string>> = {
  A: ".###./#...#/#...#/#####/#...#/#...#/#...#",
  B: "####./#...#/#...#/####./#...#/#...#/####.",
  C: ".###./#...#/#..../#..../#..../#...#/.###.",
  D: "####./#...#/#...#/#...#/#...#/#...#/####.",
  E: "#####/#..../#..../####./#..../#..../#####",
  F: "#####/#..../#..../####./#..../#..../#....",
  G: ".###./#...#/#..../#.###/#...#/#...#/.###.",
  H: "#...#/#...#/#...#/#####/#...#/#...#/#...#",
  I: ".###./..#../..#../..#../..#../..#../.###.",
  J: "..###/...#./...#./...#./...#./#..#./.##..",
  K: "#...#/#..#./#.#../##.../#.#../#..#./#...#",
  L: "#..../#..../#..../#..../#..../#..../#####",
  M: "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#",
  N: "#...#/##..#/#.#.#/#..##/#...#/#...#/#...#",
  O: ".###./#...#/#...#/#...#/#...#/#...#/.###.",
  P: "####./#...#/#...#/####./#..../#..../#....",
  Q: ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#",
  R: "####./#...#/#...#/####./#.#../#..#./#...#",
  S: ".####/#..../#..../.###./....#/....#/####.",
  T: "#####/..#../..#../..#../..#../..#../..#..",
  U: "#...#/#...#/#...#/#...#/#...#/#...#/.###.",
  V: "#...#/#...#/#...#/#...#/#...#/.#.#./..#..",
  W: "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#",
  X: "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
  Y: "#...#/#...#/.#.#./..#../..#../..#../..#..",
  Z: "#####/....#/...#./..#../.#.../#..../#####",
  "0": ".###./#...#/#..##/#.#.#/##..#/#...#/.###.",
  "1": "..#../.##../..#../..#../..#../..#../.###.",
  "2": ".###./#...#/....#/...#./..#../.#.../#####",
  "3": ".###./#...#/....#/..##./....#/#...#/.###.",
  "4": "...#./..##./.#.#./#..#./#####/...#./...#.",
  "5": "#####/#..../####./....#/....#/#...#/.###.",
  "6": "..##./.#.../#..../####./#...#/#...#/.###.",
  "7": "#####/....#/...#./..#../.#.../.#.../.#...",
  "8": ".###./#...#/#...#/.###./#...#/#...#/.###.",
  "9": ".###./#...#/#...#/.####/....#/...#./.##..",
  "!": "..#../..#../..#../..#../..#../...../..#..",
  "?": ".###./#...#/....#/...#./..#../...../..#..",
  ".": "...../...../...../...../...../.##../.##..",
  ",": "...../...../...../...../.##../..#../.#...",
  ":": "...../.##../.##../...../.##../.##../.....",
  ";": "...../.##../.##../...../.##../..#../.#...",
  "'": "..#../..#../.#.../...../...../...../.....",
  '"': ".#.#./.#.#./...../...../...../...../.....",
  "-": "...../...../...../#####/...../...../.....",
  "/": "....#/....#/...#./..#../.#.../#..../#....",
  "+": "...../..#../..#../#####/..#../..#../.....",
  "×": "...../#...#/.#.#./..#../.#.#./#...#/.....",
  "(": "...#./..#../.#.../.#.../.#.../..#../...#.",
  ")": ".#.../..#../...#./...#./...#./..#../.#...",
  "%": "##..#/##..#/...#./..#../.#.../#..##/#..##",
  "=": "...../...../#####/...../#####/...../.....",
  "&": ".##../#..#./#.#../.#.../#.#.#/#..#./.##.#",
  "#": ".#.#./#####/.#.#./.#.#./.#.#./#####/.#.#.",
  "*": "...../#.#.#/.###./#####/.###./#.#.#/.....",
  "·": "...../...../...../..#../...../...../.....",
  "♥": "...../.#.#./#####/#####/.###./..#../.....",
  "★": "..#../..#../#####/.###./.###./.#.#./#...#",
  "▶": ".#.../.##../.###./.####/.###./.##../.#...",
  "◀": "...#./..##./.###./####./.###./..##./...#.",
  "▼": "...../...../#####/.###./..#../...../.....",
  "▲": "...../...../..#../.###./#####/...../.....",
  " ": "...../...../...../...../...../...../.....",
};

/** Characters that print as another (curly quotes, the ASCII x for ×). */
const ALIASES: Readonly<Record<string, string>> = {
  "\u2019": "'",
  "\u2018": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2014": "-",
  "\u2013": "-",
  "\u2026": ".",
};

function normalise(ch: string): string {
  const up = ch.toUpperCase();
  return ALIASES[up] ?? up;
}

/** True when `ch` has a glyph (after upper-casing). */
export function hasGlyph(ch: string): boolean {
  return normalise(ch) in GLYPHS;
}

/** Every character the font draws, for the coverage test and the gallery. */
export const GLYPH_CHARS: readonly string[] = Object.keys(GLYPHS);

/** The 5×7 rows of one glyph (for the gallery and the logo). */
export function glyphRows(ch: string): readonly string[] {
  return (GLYPHS[normalise(ch)] ?? GLYPHS["?"] ?? "").split("/");
}

/** Width in pixels of `text` in 8 px cells. */
export function textWidth(text: string): number {
  return Array.from(text).length * CELL;
}

const glyphCache = new Map<string, Surface>();
onCacheReset(() => glyphCache.clear());

function glyphSurface(ch: string, colour: string): Surface {
  const key = `${ch}|${colour}`;
  let s = glyphCache.get(key);
  if (!s) {
    const buf = createBuffer(GLYPH_W, GLYPH_H);
    stamp(buf, glyphRows(ch), { "#": colour });
    s = toSurface(buf);
    glyphCache.set(key, s);
  }
  return s;
}

export interface TextOptions {
  /** A 1-px drop shadow below-right in this colour. */
  readonly shadow?: string;
  /** Integer scale (the zone card's big lines). */
  readonly scale?: number;
  /** Cell pitch in px (default 8); 6 packs a short command word tighter. */
  readonly pitch?: number;
}

/**
 * Draw `text` with its first cell's top-left at (x, y). Each glyph sits at
 * column 1 of its 8×8 cell, so a string of n characters spans n·8 px with
 * the ink centred in it.
 */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  colour: string,
  options: TextOptions = {},
): void {
  const scale = options.scale ?? 1;
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const raw of Array.from(text)) {
    const ch = normalise(raw);
    if (ch !== " ") {
      if (options.shadow) blit(ctx, glyphSurface(ch, options.shadow), cx + scale * 2, cy + scale, scale);
      blit(ctx, glyphSurface(ch, colour), cx + scale, cy, scale);
    }
    cx += (options.pitch ?? CELL) * scale;
  }
}

/** Draw `text` centred on x. */
export function drawTextCentred(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  colour: string,
  options: TextOptions = {},
): void {
  const w = textWidth(text) * (options.scale ?? 1);
  drawText(ctx, text, Math.round(cx - w / 2), y, colour, options);
}

/** Draw `text` so its last cell ends at x. */
export function drawTextRight(
  ctx: CanvasRenderingContext2D,
  text: string,
  right: number,
  y: number,
  colour: string,
  options: TextOptions = {},
): void {
  drawText(ctx, text, right - textWidth(text) * (options.scale ?? 1), y, colour, options);
}

/* ----------------------------------------------------- 3×5 popup digits --- */

const MINI: Readonly<Record<string, string>> = {
  "0": "###/#.#/#.#/#.#/###",
  "1": ".#./##./.#./.#./###",
  "2": "###/..#/###/#../###",
  "3": "###/..#/.##/..#/###",
  "4": "#.#/#.#/###/..#/..#",
  "5": "###/#../###/..#/###",
  "6": "###/#../###/#.#/###",
  "7": "###/..#/.#./.#./.#.",
  "8": "###/#.#/###/#.#/###",
  "9": "###/#.#/###/..#/###",
};

const miniCache = new Map<string, Surface>();
onCacheReset(() => miniCache.clear());

function miniSurface(ch: string, colour: string): Surface | null {
  const rows = MINI[ch];
  if (!rows) return null;
  const key = `${ch}|${colour}`;
  let s = miniCache.get(key);
  if (!s) {
    const buf = createBuffer(3, 5);
    stamp(buf, rows.split("/"), { "#": colour });
    s = toSurface(buf);
    miniCache.set(key, s);
  }
  return s;
}

/** Width of a 3×5 digit string (4 px pitch, no trailing gap). */
export function miniWidth(text: string): number {
  return Math.max(0, text.length * 4 - 1);
}

/** Draw digits in the 3×5 popup face, centred on cx, with a 1-px ink outline. */
export function drawMiniCentred(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  colour: string,
  outline: string,
): void {
  const x0 = Math.round(cx - miniWidth(text) / 2);
  const draw = (dx: number, dy: number, c: string) => {
    Array.from(text).forEach((ch, i) => {
      const s = miniSurface(ch, c);
      if (s) blit(ctx, s, x0 + i * 4 + dx, Math.round(y) + dy, 1);
    });
  };
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const) {
    draw(dx, dy, outline);
  }
  draw(0, 0, colour);
}
