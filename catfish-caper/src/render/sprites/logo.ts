/**
 * The title logo (SPEC §7.1): `CATFISH` over `CAPER` in chunky letters, 16
 * px tall with their outline, coral and cream with an ink outline (each word
 * is one 4-colour background palette: fill, shine, shade, ink). Letters
 * are hand-drawn masks (ours, 3-px strokes); shine and shade are derived from
 * each mask's top and bottom edges, the same light-from-above rule the walls
 * use.
 */
import { LOGO } from "../palette";
import { createBuffer, getPx, setPx, type PixelBuffer } from "../pixels";
import { addOutline, type Rows } from "./build";

const LETTERS: Readonly<Record<string, Rows>> = {
  C: [
    "...######..",
    ".##########",
    "####....###",
    "###......##",
    "###........",
    "###........",
    "###........",
    "###........",
    "###........",
    "###........",
    "###......##",
    "####....###",
    ".##########",
    "...######..",
  ],
  A: [
    "....###....",
    "...#####...",
    "..###.###..",
    "..###.###..",
    ".###...###.",
    ".###...###.",
    "###.....###",
    "###.....###",
    "###########",
    "###########",
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
  ],
  T: [
    "###########",
    "###########",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
    "....###....",
  ],
  F: [
    "##########",
    "##########",
    "###.......",
    "###.......",
    "###.......",
    "########..",
    "########..",
    "###.......",
    "###.......",
    "###.......",
    "###.......",
    "###.......",
    "###.......",
    "###.......",
  ],
  I: [
    "#######",
    "#######",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "..###..",
    "#######",
    "#######",
  ],
  S: [
    "..#######..",
    ".#########.",
    "###.....###",
    "###........",
    "###........",
    ".#######...",
    "..########.",
    "........###",
    "........###",
    "........###",
    "###.....###",
    "###.....###",
    ".#########.",
    "..#######..",
  ],
  H: [
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
    "###########",
    "###########",
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
    "###.....###",
  ],
  P: [
    "#########..",
    "##########.",
    "###....####",
    "###.....###",
    "###.....###",
    "###....####",
    "##########.",
    "#########..",
    "###........",
    "###........",
    "###........",
    "###........",
    "###........",
    "###........",
  ],
  E: [
    "##########",
    "##########",
    "###.......",
    "###.......",
    "###.......",
    "########..",
    "########..",
    "###.......",
    "###.......",
    "###.......",
    "###.......",
    "###.......",
    "##########",
    "##########",
  ],
  R: [
    "#########..",
    "##########.",
    "###....####",
    "###.....###",
    "###.....###",
    "###....####",
    "##########.",
    "#########..",
    "###..###...",
    "###...###..",
    "###...###..",
    "###....###.",
    "###....###.",
    "###.....###",
  ],
};

const LETTER_H = 14;
const GAP = 1;

export interface LogoStyle {
  readonly fill: string;
  readonly shine: string;
  readonly shade: string;
}

export const LOGO_TOP: LogoStyle = { fill: LOGO.coral, shine: LOGO.creamShade, shade: LOGO.coralShade };
export const LOGO_BOTTOM: LogoStyle = { fill: LOGO.cream, shine: LOGO.cream, shade: LOGO.creamShade };

/** A word in the logo face: outline 1 px all round, a 2-px drop shadow below. */
export function paintLogoWord(word: string, style: LogoStyle): PixelBuffer {
  const masks = Array.from(word).map((ch) => LETTERS[ch] ?? LETTERS.I ?? []);
  const inner = masks.reduce((w, m) => w + (m[0]?.length ?? 0), 0) + GAP * (masks.length - 1);
  const w = inner + 2;
  const h = LETTER_H + 2 + 2;
  const mask = createBuffer(w, h);
  let x0 = 1;
  for (const m of masks) {
    m.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === "#") setPx(mask, x0 + x, 1 + y, "#");
    });
    x0 += (m[0]?.length ?? 0) + GAP;
  }
  const body = createBuffer(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!getPx(mask, x, y)) continue;
      const top = !getPx(mask, x, y - 1);
      const bottom = !getPx(mask, x, y + 1) || !getPx(mask, x, y + 2);
      setPx(body, x, y, top ? style.shine : bottom ? style.shade : style.fill);
    }
  }
  addOutline(body, LOGO.outline);
  // The drop shadow is the outlined body moved two rows down, in ink: an extruded
  // outline, so the logo stays a 4-colour background palette.
  const buf = createBuffer(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = getPx(body, x, y) ?? (getPx(body, x, y - 2) ? LOGO.outline : null);
      if (c) setPx(buf, x, y, c);
    }
  }
  return buf;
}
