/**
 * Tidbit, the mercat (SPEC §8.3, lane 02 §4.1): an orange tabby head and
 * paws on a scaled teal fish tail. 16×16 with a 12×12 body. Three palettes
 * share the ink — the tabby body, the fish tail, and the blush (pink nose and
 * inner ears, white eye shine) — each half of the sprite picking its own, as
 * lane 02 §3.2's OBJ palettes allow. The face matches the title mascot
 * (`mascot.ts`, D24): big shiny eyes, a pink nose over a small "w" mouth, an
 * "M" of tabby stripes on the forehead, whiskers.
 *
 * Legend: o orange · c cream · k ink detail · t teal · f foam (scales, fin
 * rays) · p pink · s white shine · w whisker (cream, painted past the outline).
 */
import type { Dir } from "@/engine";

import { CAT_BLUSH, CAT_BODY, CAT_TAIL, INK } from "../palette";
import type { PixelBuffer } from "../pixels";
import { buildMap, row, type MapStyle, type Rows } from "./build";

const STYLE: MapStyle = {
  legend: {
    o: CAT_BODY.base,
    c: CAT_BODY.light,
    k: INK,
    t: CAT_TAIL.base,
    f: CAT_TAIL.light,
    p: CAT_BLUSH.base,
    s: CAT_BLUSH.light,
    w: CAT_BODY.light,
  },
  outline: INK,
  overlay: "w",
};

const R = (...parts: (number | string)[]): string => row(16, ...parts);
const O = (n: number): string => "o".repeat(n);

/*
 * Facing right: two ears (the near one pink inside), a forehead stripe pair,
 * a big shiny eye, a cream muzzle with a pink nose at the tip, a whisker past
 * the outline, a paw under the chin, and the scaled tail streaming back into
 * a forked fluke. Frame A: fluke up. Frame B: fluke down.
 */
const RIGHT_A: Rows = [
  "................",
  "................",
  "........o...o...",
  ".......oo..opo..",
  "t.....ookokooo..",
  "tt...oooooskoo..",
  ".tt..oooookkccp.",
  ".ttt.oooooockc.w",
  "..tfttooooocc...",
  "tftfttoooooc....",
  "tt.tfttoooo.....",
  "....tt..........",
  "................",
  "................",
  "................",
  "................",
];

const RIGHT_B: Rows = [
  "................",
  "................",
  "........o...o...",
  ".......oo..opo..",
  "......ookokooo..",
  ".....oooooskoo..",
  ".....oooookkccp.",
  "...ttoooooockc.w",
  "tttfttooooocc...",
  "tftfttoooooc....",
  ".ttftt.oooo.....",
  ".tt.t...........",
  "tt..............",
  "t...............",
  "................",
  "................",
];

/*
 * Seen from behind (up) or the front (down) the fluke is a horizontal fan
 * below a narrow tail, like a whale's: frame A spreads it flat, frame B
 * flicks the tips up. Never two diagonal lobes, which read as legs.
 */
const FLUKE_A: Rows = [R(5, "tftftf"), R(6, "tftt"), R(3, "t", 7, "tt", 12, "t"), R(3, "ttfttttftt"), R(4, "ttt", 9, "ttt"), R()];
const FLUKE_B: Rows = [R(5, "ftftft"), R(6, "tttf"), R(7, "tt"), R(4, "tfttttft"), R(5, "tt", 9, "tt"), R()];

/* Swimming up: the back of her head (tabby stripes running down from the crown), whiskers past her cheeks, the fluke below. */
const UP_TOP: Rows = [
  R(),
  R(3, "oo", 11, "oo"),
  R(3, O(10), 5, "k", 7, "kk", 10, "k"),
  R(2, O(12), 7, "kk"),
  R(2, O(12)),
  R(2, O(12)),
  R(1, "w", 2, O(12), 14, "w"),
  R(3, O(10)),
  R(4, O(8)),
];

const UP_A: Rows = [...UP_TOP, ...FLUKE_A, R()];
const UP_B: Rows = [...UP_TOP, ...FLUKE_B, R()];

/* Swimming down: her face — the mascot's, small — with whiskers out both sides, paws, the fluke behind. */
const FACE_TOP: Rows = [
  R(),
  R(3, "oo", 11, "oo"),
  R(3, "opokookopo"),
  R(2, O(12), 7, "kk"),
];

const DOWN_FACE: Rows = [
  ...FACE_TOP,
  R(2, O(12), 4, "sk", 10, "sk"),
  R(2, O(12), 4, "kk", 10, "kk"),
  R(0, "w", 1, O(14), 15, "w", 3, "p", 6, "cppc", 12, "p"),
  R(0, "w", 2, O(12), 15, "w", 6, "kcck"),
  R(3, O(10), 7, "kk"),
];

const DOWN_A: Rows = [...DOWN_FACE, R(3, "cc", 5, O(6), 11, "cc"), ...FLUKE_A];
const DOWN_B: Rows = [...DOWN_FACE, R(3, "cc", 5, O(6), 11, "cc"), ...FLUKE_B];

/* Faint (SPEC §8.3): shock, belly-up, curled, three bubbles, pop, sparkle. */
const FAINT_SHOCK: Rows = [
  ...FACE_TOP,
  R(2, O(12), 4, "kk", 10, "kk"),
  R(2, O(12), 4, "kk", 10, "kk"),
  R(0, "w", 1, O(14), 15, "w", 6, "cppc"),
  R(0, "w", 2, O(12), 15, "w", 6, "ckkc"),
  R(3, O(10), 6, "ckkc"),
  R(3, "cc", 5, O(6), 11, "cc"),
  ...FLUKE_A,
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

/* Cheer (level clear): eyes shut happy (^ ^), mouth open in a grin, sparkles; frame B hops. */
const CHEER_BODY: Rows = [
  R(3, "oo", 11, "oo"),
  R(3, "opokookopo"),
  R(2, O(12), 7, "kk"),
  R(2, O(12), 4, "kk", 10, "kk"),
  R(2, O(12), 3, "k", 6, "k", 9, "k", 12, "k"),
  R(0, "w", 1, O(14), 15, "w", 3, "p", 6, "cppc", 12, "p"),
  R(0, "w", 2, O(12), 15, "w", 6, "kkkk"),
  R(3, O(10), 6, "kppk"),
  R(2, "cc", 4, O(8), 7, "kk", 12, "cc"),
  ...FLUKE_A.slice(0, 5),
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
  ".op..po.",
  ".ookkoo.",
  ".okooko.",
  ".ocppco.",
  "..oooo..",
  "........",
];

export function paintLifeIcon(): PixelBuffer {
  return buildMap(LIFE, { legend: { o: CAT_BODY.base, c: CAT_BODY.light, k: INK, p: CAT_BLUSH.base }, outline: INK });
}
