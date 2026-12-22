/**
 * The four sharks (SPEC §8.3, lane 02 §4.2), each told apart by silhouette
 * before colour:
 * - Gnash, great white: the tallest triangular dorsal fin, cone snout, white
 *   belly and a toothy grin;
 * - Mallet, hammerhead: the head is a mallet — a bar across the front with an
 *   eye at each end;
 * - Jag, tiger shark: ink zigzag stripes down the flank, a long upper tail lobe;
 * - Nub, nurse shark: the smallest, low and round, two rounded dorsal fins and
 *   barbels under the snout.
 *
 * Views: right (left mirrors it), up (from behind: the dorsal fin rises, the
 * tail below), down (the face). Frames: A and B swing the tail; F is the
 * fin-flick that telegraphs a reversal (the dorsal fin tilts back).
 *
 * Legend: b base · l light · k ink detail · e eye (ink; the dazed variant puts
 * a spiral here).
 */
import type { Dir, SharkKind } from "@/engine";

import { DAZED, INK, SHARK_PALETTE, type SpritePalette } from "../palette";
import { setPx, type PixelBuffer } from "../pixels";
import { buildMap, find, patch, row, type MapStyle, type Rows } from "./build";

const R = (...parts: (number | string)[]): string => row(16, ...parts);

interface Views {
  readonly right: readonly [Rows, Rows, Rows];
  readonly up: readonly [Rows, Rows, Rows];
  readonly down: readonly [Rows, Rows, Rows];
}

/* ------------------------------------------------------------- Gnash --- */

const GNASH_R: Rows = [
  "................",
  "................",
  ".......b........",
  "......bb........",
  "b....bbbb.......",
  "bb..bbbbbbbb....",
  ".bbbbbbbbbbbbb..",
  "..bbbbbbbbbbebb.",
  "..bbbbbbbbbbbbbb",
  "..bbbblblblkkkk.",
  ".bb.llllllllll..",
  "bb...lbbllll....",
  "b.....bb........",
  "................",
  "................",
  "................",
];

/* Seen from above, swimming up: snout first, swept pectorals, the dorsal fin
 * a dark ridge on the spine, a crescent tail. Frames B swing the tail. */
const TAIL_LEFT: Readonly<Record<number, string>> = {
  11: R(6, "bb"),
  12: R(6, "bb"),
  13: R(4, "bbbb"),
  14: R(3, "bb", 7, "bb"),
};

const GNASH_UP: Rows = [
  R(),
  R(7, "bb"),
  R(6, "bbbb"),
  R(6, "bbbb"),
  R(5, "bbbbbb"),
  R(5, "bbbbbb"),
  R(4, "bbbbbbbb"),
  R(2, "bbbbbbbbbbbb"),
  R(1, "bbb", 5, "bbbbbb", 12, "bbb"),
  R(1, "b", 6, "bbbb", 14, "b"),
  R(6, "bbbb"),
  R(7, "bb"),
  R(7, "bb"),
  R(5, "bbbbbb"),
  R(4, "bb", 10, "bb"),
  R(),
];

const GNASH: Views = {
  right: [
    GNASH_R,
    patch(GNASH_R, {
      4: ".....bbbb.......",
      5: "b...bbbbbbbb....",
      6: "bbbbbbbbbbbbbb..",
      10: "bbb.llllllllll..",
      11: "bb...lbbllll....",
      12: "b.....bb........",
      13: "................",
    }),
    patch(GNASH_R, { 2: "......b.........", 3: ".....bb.........", 4: "b....bbbb......." }),
  ],
  up: [GNASH_UP, patch(GNASH_UP, TAIL_LEFT), patch(GNASH_UP, { 1: R(6, "bb"), 2: R(5, "bbbb") })],
  down: [
    [
      "................",
      ".......bb.......",
      "......bbbb......",
      "....bbbbbbbb....",
      "...bbbbbbbbbb...",
      "..bbebbbbbbebb..",
      "..bbbbbbbbbbbb..",
      ".bbkkkkkkkkkkbb.",
      ".bblklklklklkbb.",
      "b.bllllllllllb.b",
      "bb.bllllllllb.bb",
      ".b..bllllllb..b.",
      ".....bbbbbb.....",
      "......b..b......",
      "................",
      "................",
    ],
    [
      "................",
      ".......bb.......",
      "......bbbb......",
      "....bbbbbbbb....",
      "...bbbbbbbbbb...",
      "..bbebbbbbbebb..",
      "..bbbbbbbbbbbb..",
      ".bbkkkkkkkkkkbb.",
      ".bblklklklklkbb.",
      ".bbllllllllllbb.",
      "b..bllllllllb..b",
      "bb..bllllllb..bb",
      ".....bbbbbb.....",
      "......b..b......",
      "................",
      "................",
    ],
    [
      "................",
      "......bb........",
      ".....bbbb.......",
      "....bbbbbbbb....",
      "...bbbbbbbbbb...",
      "..bbebbbbbbebb..",
      "..bbbbbbbbbbbb..",
      ".bbkkkkkkkkkkbb.",
      ".bblklklklklkbb.",
      "b.bllllllllllb.b",
      "bb.bllllllllb.bb",
      ".b..bllllllb..b.",
      ".....bbbbbb.....",
      "......b..b......",
      "................",
      "................",
    ],
  ],
};

/* ------------------------------------------------------------ Mallet --- */

const MALLET_R: Rows = [
  "................",
  "................",
  "......b.........",
  ".....bb.........",
  "b...bbbb........",
  "bb.bbbbbbb..bbb.",
  ".bbbbbbbbbbbbeb.",
  "..bbbbbbbbbbbbb.",
  "..bbllllllllkkb.",
  ".bb..llllll.bbb.",
  "bb....bb........",
  "b...............",
  "................",
  "................",
  "................",
  "................",
];

const MALLET_UP: Rows = [
  R(),
  R(),
  R(1, "bbbbbbbbbbbbbb"),
  R(1, "ebbbbbbbbbbbbe"),
  R(6, "bbbb"),
  R(6, "bbbb"),
  R(6, "bbbb"),
  R(3, "bbbbbbbbbb"),
  R(2, "bb", 5, "bbbbbb", 11, "bb"),
  R(6, "bbbb"),
  R(6, "bbbb"),
  R(7, "bb"),
  R(7, "bb"),
  R(5, "bbbbbb"),
  R(4, "bb", 10, "bb"),
  R(),
];

const MALLET: Views = {
  right: [
    MALLET_R,
    patch(MALLET_R, {
      4: "....bbbb........",
      5: "b..bbbbbbb..bbb.",
      6: "bbbbbbbbbbbbbeb.",
      9: "bbb..llllll.bbb.",
      10: "b.....bb........",
      11: "................",
    }),
    patch(MALLET_R, { 2: ".....b..........", 3: "....bb.........." }),
  ],
  up: [MALLET_UP, patch(MALLET_UP, TAIL_LEFT), patch(MALLET_UP, { 2: R(0, "bbbbbbbbbbbbbb"), 3: R(0, "ebbbbbbbbbbbbe") })],
  down: [
    [
      "................",
      ".......bb.......",
      "......bbbb......",
      ".bbbbbbbbbbbbbb.",
      ".ebbbbbbbbbbbbe.",
      ".bbbbbbbbbbbbbb.",
      ".....bbbbbb.....",
      ".....bkkkkb.....",
      "....bllllllb....",
      "...bbllllllbb...",
      "..bb.llllll.bb..",
      "..b..bllllb..b..",
      "......bbbb......",
      "......b..b......",
      "................",
      "................",
    ],
    [
      "................",
      ".......bb.......",
      "......bbbb......",
      ".bbbbbbbbbbbbbb.",
      ".ebbbbbbbbbbbbe.",
      ".bbbbbbbbbbbbbb.",
      ".....bbbbbb.....",
      ".....bkkkkb.....",
      "....bllllllb....",
      "..bbbllllllbbb..",
      ".bb..llllll..bb.",
      ".....bllllb.....",
      "......bbbb......",
      "......b..b......",
      "................",
      "................",
    ],
    [
      "................",
      "......bb........",
      ".....bbbb.......",
      ".bbbbbbbbbbbbbb.",
      ".ebbbbbbbbbbbbe.",
      ".bbbbbbbbbbbbbb.",
      ".....bbbbbb.....",
      ".....bkkkkb.....",
      "....bllllllb....",
      "...bbllllllbb...",
      "..bb.llllll.bb..",
      "..b..bllllb..b..",
      "......bbbb......",
      "......b..b......",
      "................",
      "................",
    ],
  ],
};

/* --------------------------------------------------------------- Jag --- */

/* Long and low; a small fin set back; ink bars down the flank; a long upper tail lobe. */
const JAG_BODY: Rows = [
  R(2, "bbbkbbbkbbbkb"),
  R(2, "bbkbbbkbbbkbebb"),
  R(2, "bbbbbbbbbbbbbbb"),
];

const JAG_R: Rows = [
  R(),
  R(),
  R(0, "b"),
  R(0, "bb"),
  R(1, "bb", 7, "bb"),
  R(1, "bbb", 6, "bbbb"),
  ...JAG_BODY,
  R(2, "bb", 5, "lllllllkkk"),
  R(1, "bb", 5, "bbllllll"),
  R(0, "b", 6, "bb"),
  R(),
  R(),
  R(),
  R(),
];

const JAG_R_B: Rows = [
  R(),
  R(),
  R(),
  R(),
  R(7, "bb"),
  R(0, "bb", 6, "bbbb"),
  R(0, "bbbbbkbbbkbbbkb"),
  R(1, "bbbkbbbkbbbkbebb"),
  R(2, "bbbbbbbbbbbbbbb"),
  R(1, "bbb", 5, "lllllllkkk"),
  R(0, "bb", 5, "bbllllll"),
  R(0, "b", 6, "bb"),
  R(),
  R(),
  R(),
  R(),
];

const JAG_UP: Rows = [
  R(),
  R(7, "bb"),
  R(7, "bb"),
  R(6, "bbbb"),
  R(6, "bkkb"),
  R(6, "bbbb"),
  R(3, "bbbbbbbbbb"),
  R(2, "bb", 6, "bkkb", 12, "bb"),
  R(2, "b", 6, "bbbb", 13, "b"),
  R(6, "bkkb"),
  R(7, "bb"),
  R(7, "kk"),
  R(7, "bb"),
  R(6, "bbbb"),
  R(4, "bbb", 9, "bbb"),
  R(),
];

const JAG_DOWN: Rows = [
  R(),
  R(),
  R(7, "bb"),
  R(6, "bbbb"),
  R(4, "bbkbbkbb"),
  R(3, "bbkbbbbkbb"),
  R(2, "bbbebbbbebbb"),
  R(2, "bkbbbbbbbbkb"),
  R(2, "bbbkbbbbkbbb"),
  R(1, "bb", 3, "bbbkkkkbbb", 13, "bb"),
  R(0, "bb", 4, "bllllllb", 14, "bb"),
  R(5, "bbbbbb"),
  R(6, "b", 9, "b"),
  R(),
  R(),
  R(),
];

const JAG: Views = {
  right: [JAG_R, JAG_R_B, patch(JAG_R, { 4: R(1, "bb", 6, "bb"), 5: R(1, "bbb", 5, "bbbbb") })],
  up: [
    JAG_UP,
    patch(JAG_UP, { 12: R(8, "bb"), 13: R(7, "bbbb"), 14: R(5, "bbb", 10, "bbb") }),
    patch(JAG_UP, { 1: R(6, "bb"), 2: R(6, "bb") }),
  ],
  down: [
    JAG_DOWN,
    patch(JAG_DOWN, { 9: R(0, "bbb", 3, "bbbkkkkbbb", 13, "bbb"), 10: R(0, "b", 4, "bllllllb", 15, "b") }),
    patch(JAG_DOWN, { 2: R(6, "bb"), 3: R(5, "bbbb") }),
  ],
};

/* --------------------------------------------------------------- Nub --- */

/* The smallest: low and round, two rounded dorsal fins, barbels, a long low tail. */
const NUB_R: Rows = [
  R(),
  R(),
  R(),
  R(),
  R(),
  R(5, "bb", 9, "bb"),
  R(0, "b", 4, "bbbb", 8, "bbbb"),
  R(0, "bb", 3, "bbbbbbbbbbb"),
  R(0, "bbbbbbbbbbbbbebb"),
  R(1, "bbbbb", 6, "lllllllll"),
  R(4, "bb", 7, "lllllkk"),
  R(12, "k", 14, "k"),
  R(),
  R(),
  R(),
  R(),
];

const NUB_UP: Rows = [
  R(),
  R(),
  R(),
  R(6, "bbbb"),
  R(5, "bbbbbb"),
  R(5, "bbbbbb"),
  R(4, "bbbbbbbb"),
  R(2, "bbbbbbbbbbbb"),
  R(1, "bbb", 5, "bbbbbb", 12, "bbb"),
  R(1, "b", 5, "bbbbbb", 14, "b"),
  R(6, "bbbb"),
  R(7, "bb"),
  R(6, "bbbb"),
  R(5, "bb", 9, "bb"),
  R(),
  R(),
];

const NUB_DOWN: Rows = [
  R(),
  R(),
  R(),
  R(6, "bbbb"),
  R(5, "bbbbbb"),
  R(4, "bbbbbbbb"),
  R(4, "bebbbbeb"),
  R(3, "bbbbbbbbbb"),
  R(3, "bbbbkkbbbb"),
  R(1, "bbb", 4, "bllllllb", 12, "bbb"),
  R(0, "bb", 5, "bllllb", 14, "bb"),
  R(6, "k", 9, "k"),
  R(6, "k", 9, "k"),
  R(),
  R(),
  R(),
];

const NUB: Views = {
  right: [
    NUB_R,
    patch(NUB_R, {
      6: R(4, "bbbb", 8, "bbbb"),
      7: R(0, "bb", 3, "bbbbbbbbbbb"),
      8: R(0, "bbbbbbbbbbbbbebb"),
      9: R(0, "bbbbbb", 6, "lllllllll"),
      10: R(0, "b", 4, "bb", 7, "lllllkk"),
    }),
    patch(NUB_R, { 5: R(4, "bb", 8, "bb") }),
  ],
  up: [
    NUB_UP,
    patch(NUB_UP, { 12: R(7, "bbbb"), 13: R(6, "bb", 10, "bb") }),
    patch(NUB_UP, { 3: R(5, "bbbb"), 4: R(5, "bbbbb") }),
  ],
  down: [
    NUB_DOWN,
    patch(NUB_DOWN, { 9: R(2, "bb", 4, "bllllllb", 12, "bb"), 10: R(1, "bb", 5, "bllllb", 13, "bb") }),
    patch(NUB_DOWN, { 3: R(5, "bbbb"), 4: R(5, "bbbbb") }),
  ],
};

export const SHARK_VIEWS: Readonly<Record<SharkKind, Views>> = {
  hunter: GNASH,
  ambusher: MALLET,
  pincer: JAG,
  shy: NUB,
};

/** Frames per view: A, B (tail swing) and F (the fin-flick). */
export const SHARK_FRAMES = 3;
export const FLICK_FRAME = 2;

function styleFor(p: SpritePalette): MapStyle {
  return { legend: { b: p.base, l: p.light, k: p.ink, e: p.ink }, outline: p.ink };
}

function rowsFor(kind: SharkKind, dir: Dir, frame: number): { rows: Rows; mirror: boolean } {
  const views = SHARK_VIEWS[kind];
  const f = Math.max(0, Math.min(2, frame)) as 0 | 1 | 2;
  switch (dir) {
    case "right":
      return { rows: views.right[f], mirror: false };
    case "left":
      return { rows: views.right[f], mirror: true };
    case "up":
      return { rows: views.up[f], mirror: false };
    case "down":
      return { rows: views.down[f], mirror: false };
  }
}

export function paintShark(kind: SharkKind, dir: Dir, frame: number): PixelBuffer {
  const { rows, mirror } = rowsFor(kind, dir, frame);
  return buildMap(rows, styleFor(SHARK_PALETTE[kind]), { mirror });
}

/**
 * The 3×3 dazed eye (D19): a spiral where the face is seen head-on, and a
 * tighter swirl in the cramped side view. `l` is the palette's light.
 */
const SPIRAL_FRONT: Rows = ["kkk", "klk", "llk"];
const SPIRAL_SIDE: Rows = ["kkk", "klk", "llk"];

/**
 * A dazed shark: its own silhouette in the seafoam palette with spiral eyes
 * (D19). `warn` keeps the spiral eyes but returns to the shark's own colours,
 * the "coming to" flash of the warning.
 */
export function paintDazed(kind: SharkKind, dir: Dir, frame: number, warn: boolean): PixelBuffer {
  const { rows, mirror } = rowsFor(kind, dir, frame % 2);
  const p = warn ? SHARK_PALETTE[kind] : DAZED;
  const buf = buildMap(rows, styleFor(p), { mirror });
  const w = rows[0]?.length ?? 16;
  const spiral = dir === "down" ? SPIRAL_FRONT : SPIRAL_SIDE;
  for (const eye of find(rows, "e")) {
    const ex = mirror ? w - 1 - eye.x : eye.x;
    spiral.forEach((line, sy) => {
      for (let sx = 0; sx < 3; sx++) {
        const ch = line[mirror ? 2 - sx : sx];
        const x = ex - 1 + sx;
        const y = eye.y - 1 + sy;
        if (buf.data[y * buf.w + x] === null || x < 0 || x >= buf.w) continue;
        setPx(buf, x, y, ch === "k" ? INK : p.light);
      }
    });
  }
  return buf;
}

/**
 * An eaten shark going home (SPEC §8.3, D1): a cluster of four bubbles
 * carrying a small fin in the shark's colour. No eyes. Frame 1 lifts the
 * small bubbles a pixel (the wobble).
 */
const RETURNING: readonly [Rows, Rows] = [
  [
    R(),
    R(),
    R(9, "k"),
    R(2, "ll", 8, "kk"),
    R(1, "l", 4, "l", 7, "kbk"),
    R(1, "l", 4, "l", 6, "kbbbk"),
    R(2, "ll", 5, "kkkkkk"),
    R(6, "llll"),
    R(5, "l", 7, "b", 10, "l", 13, "ll"),
    R(5, "l", 10, "l", 12, "l", 15, "l"),
    R(2, "l", 5, "l", 10, "l", 12, "l", 15, "l"),
    R(1, "l", 3, "l", 5, "l", 10, "l", 13, "ll"),
    R(2, "l", 6, "llll"),
    R(),
    R(),
    R(),
  ],
  [
    R(),
    R(),
    R(2, "ll", 9, "k"),
    R(1, "l", 4, "l", 8, "kk"),
    R(1, "l", 4, "l", 7, "kbk"),
    R(2, "ll", 6, "kbbbk"),
    R(5, "kkkkkk"),
    R(6, "llll", 13, "ll"),
    R(5, "l", 7, "b", 10, "l", 12, "l", 15, "l"),
    R(2, "l", 5, "l", 10, "l", 12, "l", 15, "l"),
    R(1, "l", 3, "l", 5, "l", 10, "l", 13, "ll"),
    R(2, "l", 5, "l", 10, "l"),
    R(6, "llll"),
    R(),
    R(),
    R(),
  ],
];

export function paintReturning(kind: SharkKind, frame: number, mirror: boolean): PixelBuffer {
  const p = SHARK_PALETTE[kind];
  return buildMap(RETURNING[frame % 2] as Rows, { legend: { b: p.base, l: p.light, k: p.ink }, outline: null }, { mirror });
}
