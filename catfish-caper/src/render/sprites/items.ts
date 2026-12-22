/**
 * Food, the power sprig, the bubble treasure, the ink cloud, current
 * chevrons, HUD icons, the menu fish and the emote bubbles (SPEC §8.3, §8.5,
 * §8.6). Every map here is ours.
 */
import type { BonusKind, Dir } from "@/engine";

import {
  BUBBLE,
  CATNIP,
  CURRENT,
  CURSOR,
  EMOTE,
  ICON_INK,
  ICON_SPENT,
  INK,
  INK_MURK,
  KRILL,
  TREASURE_PALETTE,
  UI,
} from "../palette";
import { createBuffer, setPx, type PixelBuffer } from "../pixels";
import { buildMap, type Rows } from "./build";

/* ------------------------------------------------------------ crumb --- */

/**
 * A krill at the tile centre: a 2×2 cream body with a 1-px pink tail flicked
 * behind it. Frame 1 adds a glint. 8×8 tile canvas.
 */
export function paintCrumb(frame: number): PixelBuffer {
  const buf = createBuffer(8, 8);
  setPx(buf, 3, 3, frame === 1 ? KRILL.glint : KRILL.light);
  setPx(buf, 4, 3, KRILL.light);
  setPx(buf, 3, 4, KRILL.light);
  setPx(buf, 4, 4, KRILL.light);
  setPx(buf, 2, 4, KRILL.shade);
  setPx(buf, 5, 3, KRILL.shade);
  return buf;
}

/* ----------------------------------------------------------- catnip --- */

/*
 * A leafy sprig: three pointed leaves with lit veins on a short stem, 10×10
 * so it stands out of the lane (drawn a pixel up and left of its tile).
 * Frame 1 is the blink: the leaves light up and the veins go dark.
 */
const CATNIP_MAP: Rows = [
  "..........",
  ".....b....",
  "....bbb...",
  ".bb.blb.b.",
  ".bbb.l.bb.",
  "..blblbbb.",
  "...bbblb..",
  ".....b....",
  ".....b....",
  "..........",
];

export function paintCatnip(frame: number): PixelBuffer {
  const lit = frame % 2 === 1;
  return buildMap(CATNIP_MAP, {
    legend: { b: lit ? CATNIP.light : CATNIP.base, l: lit ? CATNIP.base : CATNIP.light },
    outline: INK,
  });
}

/* ----------------------------------------------- the treasure bubble --- */

/** A 16×16 bubble: rim, a highlight arc, and a hollow middle. Frame 1 wobbles. */
export function paintBubble(frame: number): PixelBuffer {
  const buf = createBuffer(16, 16);
  const rx = frame % 2 === 1 ? 7.4 : 6.9;
  const ry = frame % 2 === 1 ? 6.6 : 6.9;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = (x + 0.5 - 8) / rx;
      const dy = (y + 0.5 - 8) / ry;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= 1 && d > 1 - 1.15 / Math.min(rx, ry)) setPx(buf, x, y, BUBBLE.ink);
    }
  }
  // Highlight arc, top-left, and a glint dot.
  for (const [x, y] of [
    [4, 4],
    [5, 3],
    [6, 3],
    [3, 5],
    [3, 6],
  ] as const) {
    setPx(buf, x, y, BUBBLE.light);
  }
  setPx(buf, 11, 11, BUBBLE.base);
  setPx(buf, 12, 10, BUBBLE.base);
  return buf;
}

/* ---------------------------------------------------------- treasures --- */

/** 10×10 fills, outlined, centred in a 16×16 canvas (SPEC §8.3). */
const TREASURES: Readonly<Record<BonusKind, Rows>> = {
  shell: [
    "..........",
    "...bbbb...",
    "..blblbl..",
    ".bblblblb.",
    ".blblblbl.",
    ".bblblblb.",
    "..bbbbbb..",
    "...bbbb...",
    "..bb..bb..",
    "..........",
  ],
  starfish: [
    "....b.....",
    "....bb....",
    "...bbbb...",
    "bbbblbbbbb",
    ".bbblbbbb.",
    "..bbbbbb..",
    "..bbbbbb..",
    ".bbb..bbb.",
    ".bb....bb.",
    "..........",
  ],
  sandDollar: [
    "...bbbb...",
    ".bbbbbbbb.",
    ".bbbblbbb.",
    "bbbbblbbbb",
    "bblllkllbb",
    "bbbbkkkbbb",
    "bbblbbblbb",
    ".blbbbblb.",
    ".bbbbbbbb.",
    "...bbbb...",
  ],
  seahorse: [
    "...bbb....",
    "..bkbbbb..",
    "..bbb.bbb.",
    "..bb......",
    "..bbl.....",
    "...bll.b..",
    "...bblbb..",
    "....bbb...",
    "...bb.b...",
    "....bb....",
  ],
  crab: [
    ".bb....bb.",
    "b.b....b.b",
    ".bb.k.k.bb",
    "..bbbbbbb.",
    ".bbbllbbbb",
    "bbbbbbbbbb",
    ".b.bbbb.b.",
    "b.b....b.b",
    "..........",
    "..........",
  ],
  puffer: [
    "..b..b....",
    "...bbbb.b.",
    "b.bbbbkbb.",
    ".bbbbbbbbb",
    "bbllllbbb.",
    ".bllllbbbb",
    "b.bllbbbb.",
    "...bbbb.b.",
    "..b..b....",
    "..........",
  ],
  anchor: [
    "....bb....",
    "...b..b...",
    "....bb....",
    "..bbbbbb..",
    "....bb....",
    "....bb....",
    "b...bb...b",
    "bb..bb..bb",
    ".bbbbbbbb.",
    "...bbbb...",
  ],
  goldfish: [
    "..........",
    "....bbb...",
    "b..bbbbbb.",
    "bb.bbbbkbb",
    ".bbbbllbbb",
    "bb.blllbb.",
    "b..bbbbb..",
    "....bb....",
    "..........",
    "..........",
  ],
  crown: [
    "..........",
    "b...bb...b",
    "bb..bb..bb",
    "bbb.bb.bbb",
    "bbbbbbbbbb",
    "bkbblbbkbb",
    "bbbbbbbbbb",
    "llllllllll",
    "..........",
    "..........",
  ],
  trident: [
    "b...b...b.",
    "b...b...b.",
    "bb..b..bb.",
    ".bbbbbbb..",
    "....b.....",
    "....b.....",
    "....b.....",
    "....b.....",
    "...bbb....",
    "..........",
  ],
};

export function paintTreasure(kind: BonusKind): PixelBuffer {
  const p = TREASURE_PALETTE[kind];
  return buildMap(TREASURES[kind], { legend: { b: p.base, l: p.light, k: p.ink }, outline: p.ink }, { w: 16, h: 16, x: 3, y: 3 });
}

/* -------------------------------------------------------------- ink --- */

/**
 * The ink cloud over one tile: a checkerboard of ink (no alpha, SPEC §8.3).
 * Frames 0/1 shimmer by swapping the checker; 2/3 are the thinning cloud.
 */
export function paintInk(frame: number): PixelBuffer {
  const buf = createBuffer(8, 8);
  const shimmer = frame % 2;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const on = frame < 2 ? (x + y + shimmer) % 2 === 0 : (x + shimmer) % 2 === 0 && (y + shimmer) % 2 === 0;
      if (on) setPx(buf, x, y, INK);
      else if ((x + 2 * y + shimmer * 2) % 4 === 1 && (frame < 2 || (x + y) % 4 === 1)) setPx(buf, x, y, INK_MURK);
    }
  }
  return buf;
}

/* ---------------------------------------------------------- chevron --- */

const CHEVRON_RIGHT: Rows = ["c..", ".c.", "..c", ".c.", "c.."];

/** A 2-px chevron pointing along the current (5 tall across the lane). */
export function paintChevron(dir: Dir): PixelBuffer {
  const legend = { c: CURRENT };
  switch (dir) {
    case "right":
      return buildMap(CHEVRON_RIGHT, { legend, outline: null });
    case "left":
      return buildMap(CHEVRON_RIGHT, { legend, outline: null }, { mirror: true });
    case "down":
    case "up": {
      const buf = createBuffer(5, 3);
      for (let i = 0; i < 5; i++) {
        const t = i < 3 ? i : 4 - i;
        setPx(buf, i, dir === "down" ? t : 2 - t, CURRENT);
      }
      return buf;
    }
  }
}

/* ------------------------------------------------------------ icons --- */

const INK_ICON: Rows = [
  "...b....",
  "..bb....",
  "..bbb...",
  ".bbbbb..",
  ".bblbb..",
  ".bllbb..",
  "..bbb...",
  "........",
];

export function paintInkIcon(spent: boolean): PixelBuffer {
  const p = spent ? ICON_SPENT : ICON_INK;
  return buildMap(INK_ICON, { legend: { b: p.base, l: p.light }, outline: INK });
}

/** The 7×5 menu cursor fish (SPEC §8.5). */
const CURSOR_FISH: Rows = ["k..kkk.", "kk.kbbk", "kkkbblk", "kk.kbbk", "k..kkk."];

export function paintCursor(): PixelBuffer {
  return buildMap(CURSOR_FISH, { legend: { k: CURSOR.ink, b: CURSOR.base, l: CURSOR.light }, outline: null });
}

/** The 3×3 "more" bubble at a text box's corner (SPEC §8.5). */
export function paintMore(frame: number): PixelBuffer {
  const rows: Rows = frame % 2 === 1 ? [".b.", "bwb", ".b."] : [".b.", "b.b", ".b."];
  return buildMap(rows, { legend: { b: UI.border2, w: UI.border3 }, outline: null });
}

/* ----------------------------------------------------------- emotes --- */

export type EmoteGlyph = "!" | "?" | "♥";

const EMOTES: Readonly<Record<EmoteGlyph, Rows>> = {
  "!": [
    ".pppppppp.",
    "pppprrpppp",
    "pppprrpppp",
    "pppprrpppp",
    "pppppppppp",
    "pppprrpppp",
    ".pppppppp.",
    "...pp.....",
    "...p......",
  ],
  "?": [
    ".pppppppp.",
    "pppkkkkppp",
    "ppppppkkpp",
    "pppppkkppp",
    "pppppppppp",
    "pppppkkppp",
    ".pppppppp.",
    "...pp.....",
    "...p......",
  ],
  "♥": [
    ".pppppppp.",
    "ppprpprppp",
    "pprrrrrrpp",
    "pprrrrrrpp",
    "ppprrrrppp",
    "pppprrpppp",
    ".pppppppp.",
    "...pp.....",
    "...p......",
  ],
};

export function paintEmote(glyph: EmoteGlyph): PixelBuffer {
  return buildMap(
    EMOTES[glyph],
    { legend: { p: EMOTE.base, r: EMOTE.light, k: EMOTE.ink }, outline: EMOTE.ink },
    { w: 12, h: 11, x: 1, y: 1 },
  );
}

/* ---------------------------------------------------- decor bubbles --- */

const DECOR: readonly Rows[] = [
  [".r.", "rwr", ".r."],
  [".rr.", "rw.r", "r..r", ".rr."],
  ["..rr..", ".r..r.", "rw...r", "r....r", ".r..r.", "..rr.."],
];

/** Small rising bubbles for the title, story and effects: 3, 4 and 6 px. */
export function paintDecorBubble(size: number): PixelBuffer {
  const rows = DECOR[Math.max(0, Math.min(2, size))] as Rows;
  return buildMap(rows, { legend: { r: BUBBLE.ink, w: BUBBLE.light }, outline: null });
}
