/**
 * Tidbit, the mercat (SPEC §8.3, lane 02 §4.1): an orange tabby head and
 * paws on a teal fish tail. 16×16 with a 12×12 body. Two palettes — the
 * tabby body and the fish tail — as lane 02 §3.2 OBJ0/OBJ1 allows (each half
 * of the sprite picks its own 3-colour palette; the ink is shared).
 *
 * Legend: o orange · c cream · k ink detail · t teal · f foam · w whisker
 * (cream, painted past the outline).
 */
import type { Dir } from "@/engine";

import { CAT_BODY, CAT_TAIL, INK } from "../palette";
import type { PixelBuffer } from "../pixels";
import { buildMap, row, type MapStyle, type Rows } from "./build";

const STYLE: MapStyle = {
  legend: {
    o: CAT_BODY.base,
    c: CAT_BODY.light,
    k: INK,
    t: CAT_TAIL.base,
    f: CAT_TAIL.light,
    w: CAT_BODY.light,
  },
  outline: INK,
  overlay: "w",
};

const R = (...parts: (number | string)[]): string => row(16, ...parts);

/* Facing right. Frame A: fluke up, mouth shut. Frame B: fluke down, mouth open. */
const HEAD_RIGHT: Rows = [
  R(),
  R(8, "o", 13, "o"),
  R(7, "oco", 12, "oco"),
  R(7, "ookokooo"),
  R(6, "ooooooooo"),
  R(6, "oooooo", 12, "k", 13, "oo"),
  R(6, "oooooo", 12, "k", 13, "ck"),
];

const RIGHT_A: Rows = [
  ...HEAD_RIGHT.slice(0, 3),
  R(0, "tt", 7, "ookokooo"),
  R(0, "ftt", 6, "ooooooooo"),
  R(1, "ftt", 6, "oooooo", 12, "k", 13, "oo"),
  R(2, "ttt", 6, "oooooo", 12, "k", 13, "ck"),
  R(3, "ttt", 6, "ooooo", 11, "cccc", 15, "w"),
  R(2, "tttt", 6, "ooooo", 11, "ccc", 15, "w"),
  R(1, "tt", 4, "t", 5, "oooooo", 11, "cc"),
  R(0, "tt", 5, "oooooc", 11, "cc"),
  R(6, "oooo", 10, "cc"),
  R(),
  R(),
  R(),
  R(),
];

const RIGHT_B: Rows = [
  ...HEAD_RIGHT.slice(0, 5),
  R(0, "tt", 6, "oooooo", 12, "k", 13, "oo"),
  R(1, "ttt", 6, "oooooo", 12, "k", 13, "ck"),
  R(2, "tttt", 6, "ooooo", 11, "cccc", 15, "w"),
  R(3, "ttt", 6, "ooooo", 11, "c", 12, "kk", 15, "w"),
  R(2, "ttt", 5, "oooooo", 11, "cc"),
  R(1, "ftt", 5, "oooooc", 11, "cc"),
  R(0, "ftt", 6, "oooo", 10, "cc"),
  R(0, "tt"),
  R(),
  R(),
  R(),
];

/* Swimming up: the back of her head (two tabby stripes), shoulders, the fluke below. */
const UP_TOP: Rows = [
  R(),
  R(4, "o", 11, "o"),
  R(4, "oo", 10, "oo"),
  R(4, "ookkkkoo"),
  R(3, "oooookkooo"),
  R(3, "oookkkkooo"),
  R(3, "oooooooooo"),
  R(4, "oooooooo"),
  R(3, "oooooooooo"),
  R(4, "oooooooo"),
  R(5, "tttttt"),
  R(6, "tttt"),
];

const UP_A: Rows = [...UP_TOP, R(7, "tt"), R(5, "fttttt"), R(4, "ft", 10, "tt"), R()];
const UP_B: Rows = [...UP_TOP, R(7, "tt"), R(5, "tttttf"), R(5, "tt", 11, "tf"), R()];

/* Swimming down: her face, whiskers out both sides, paws, the fluke behind. */
const FACE_TOP: Rows = [R(), R(4, "o", 11, "o"), R(4, "oc", 10, "co"), R(4, "ookookoo"), R(3, "ooookkoooo")];

const DOWN_FACE: Rows = [
  ...FACE_TOP,
  R(3, "ookooookoo"),
  R(3, "ookooookoo"),
  R(1, "ww", 3, "oocckkccoo", 13, "ww"),
];

const DOWN_A: Rows = [
  ...DOWN_FACE,
  R(3, "oockcckcoo"),
  R(4, "ooccccoo"),
  R(3, "cc", 5, "oooooo", 11, "cc"),
  R(5, "tttttt"),
  R(7, "tt"),
  R(5, "fttttt"),
  R(4, "ft", 10, "tt"),
  R(),
];

const DOWN_B: Rows = [
  ...DOWN_FACE,
  R(3, "oocckkccoo"),
  R(4, "oockkcoo"),
  R(3, "cc", 5, "oooooo", 11, "cc"),
  R(5, "tttttt"),
  R(7, "tt"),
  R(5, "tttttf"),
  R(5, "tt", 11, "tf"),
  R(),
];

/* Faint (SPEC §8.3): shock, belly-up, curled, three bubbles, pop, sparkle. */
const FAINT_SHOCK: Rows = [
  ...FACE_TOP,
  R(3, "o", 4, "kk", 6, "oooo", 10, "kk", 12, "o"),
  R(3, "o", 4, "kk", 6, "oooo", 10, "kk", 12, "o"),
  R(1, "ww", 3, "oocckkccoo", 13, "ww"),
  R(3, "oooc", 7, "kk", 9, "cooo"),
  R(4, "ooc", 7, "kk", 9, "coo"),
  R(3, "cc", 5, "oooooo", 11, "cc"),
  R(5, "tttttt"),
  R(7, "tt"),
  R(5, "tttttt"),
  R(4, "tt", 10, "tt"),
  R(),
];

const FAINT_CURL: Rows = [
  "................",
  "................",
  "................",
  "................",
  ".....o....o.....",
  ".....oooooo.....",
  "....okooookoo...",
  "....oooooooott..",
  "....ooccccootf..",
  "....ooccccott...",
  ".....oooooot....",
  "......tttt......",
  ".....tf.........",
  "................",
  "................",
  "................",
];

const FAINT_BUBBLES: Rows = [
  "................",
  "................",
  ".......ff.......",
  "......f..f......",
  "......f..f......",
  ".......ff.......",
  "................",
  "...ff......ff...",
  "..f..f....f..f..",
  "..f..f....f..f..",
  "...ff......ff...",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const FAINT_POP: Rows = [
  "................",
  "......f..f......",
  ".......ff.......",
  "......f..f......",
  "................",
  "................",
  "..f..f....f..f..",
  "...ff......ff...",
  "..f..f....f..f..",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const FAINT_SPARK: Rows = [
  "................",
  "................",
  ".......f........",
  "................",
  "................",
  "................",
  "................",
  "...f.......f....",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];

/* Cheer (level clear): eyes shut happy, a wide smile, sparkles; frame B hops. */
const CHEER_BODY: Rows = [
  R(4, "o", 11, "o"),
  R(4, "oc", 10, "co"),
  R(4, "oooooooo"),
  R(3, "ooookkoooo"),
  R(3, "ookoooooko"),
  R(3, "okokookoko"),
  R(1, "ww", 3, "oocckkccoo", 13, "ww"),
  R(3, "oockkkkcoo"),
  R(4, "oocccco"),
  R(2, "ccc", 5, "oooooo", 11, "ccc"),
  R(5, "tttttt"),
  R(7, "tt"),
  R(5, "fttttf"),
  R(4, "ft", 10, "tf"),
];

const CHEER_A: Rows = [R(0, "w", 15, "w"), ...CHEER_BODY, R()];
const CHEER_B: Rows = [...CHEER_BODY, R(1, "w", 14, "w"), R()];

const NO_OUTLINE: MapStyle = { ...STYLE, outline: null };

export const CAT_FRAMES = 2;
export const CAT_FAINT_FRAMES = 6;
export const CAT_CHEER_FRAMES = 2;

export function paintCat(dir: Dir, frame: number): PixelBuffer {
  const b = frame % 2 === 1;
  switch (dir) {
    case "right":
      return buildMap(b ? RIGHT_B : RIGHT_A, STYLE);
    case "left":
      return buildMap(b ? RIGHT_B : RIGHT_A, STYLE, { mirror: true });
    case "up":
      return buildMap(b ? UP_B : UP_A, STYLE);
    case "down":
      return buildMap(b ? DOWN_B : DOWN_A, STYLE);
  }
}

export function paintCatFaint(frame: number): PixelBuffer {
  switch (frame) {
    case 0:
      return buildMap(FAINT_SHOCK, STYLE);
    case 1:
      return buildMap(RIGHT_A, STYLE, { flip: true });
    case 2:
      return buildMap(FAINT_CURL, STYLE);
    case 3:
      return buildMap(FAINT_BUBBLES, NO_OUTLINE);
    case 4:
      return buildMap(FAINT_POP, NO_OUTLINE);
    default:
      return buildMap(FAINT_SPARK, NO_OUTLINE);
  }
}

export function paintCatCheer(frame: number): PixelBuffer {
  return buildMap(frame % 2 === 1 ? CHEER_B : CHEER_A, STYLE);
}

/** The 8×8 lives icon: Tidbit's head. */
const LIFE: Rows = [
  "........",
  ".o....o.",
  ".oo..oo.",
  ".oooooo.",
  ".okookoo",
  ".occcco.",
  "..oooo..",
  "........",
];

export function paintLifeIcon(): PixelBuffer {
  return buildMap(LIFE, { legend: { o: CAT_BODY.base, c: CAT_BODY.light, k: INK }, outline: INK });
}
