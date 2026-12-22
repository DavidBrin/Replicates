/**
 * The four sharks (SPEC §8.3, lane 02 §4.2, D21), always drawn in side
 * profile and told apart by silhouette before colour:
 * - Gnash, great white: the tallest triangular dorsal fin, cone snout, white
 *   belly and a toothy grin;
 * - Mallet, hammerhead: seen three-quarters, the hammer is an upright bar at
 *   the front of the body with an eye at each tip;
 * - Jag, tiger shark: ink zigzag stripes down the flank, a long upper tail lobe;
 * - Nub, nurse shark: the smallest and roundest — a big round head, a smile,
 *   two rounded dorsal fins, barbels under the snout.
 *
 * One view, facing right (left mirrors it). A shark swimming up or down keeps
 * its side profile and tilts nose-up or nose-down: the fill map is sheared a
 * pixel per few columns before the outline goes on. Frames: A and B swing the
 * tail; F is the fin-flick that telegraphs a reversal (the dorsal fin tilts
 * back).
 *
 * Legend: b base · l light · k ink detail · e eye (ink; the dazed variant puts
 * a spiral here) · w ink detail painted past the outline (Nub's barbels).
 */
import type { SharkKind } from "@/engine";

import { DAZED, INK, SHARK_PALETTE, type SpritePalette } from "../palette";
import { setPx, type PixelBuffer } from "../pixels";
import { buildMap, find, patch, row, type MapStyle, type Rows } from "./build";

const R = (...parts: (number | string)[]): string => row(16, ...parts);

/** Facing: right, or left (the mirror). */
export type SharkFacing = "right" | "left";
/** Nose-up or nose-down while swimming vertically; absent when level. */
export type SharkTilt = "up" | "down";

type Frames = readonly [Rows, Rows, Rows];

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

const GNASH: Frames = [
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
];

/* ------------------------------------------------------------ Mallet --- */

/* The hammer: an upright bar at the front of the body, a white-rimmed eye at each tip. */
const MALLET_R: Rows = [
  "................",
  "................",
  "...........lll..",
  "......b....lel..",
  ".....bb.....bb..",
  "b...bbbbbbbbbb..",
  "bb.bbbbbbbbbbb..",
  ".bbbbbbbbbbbbk..",
  "..bbllllllllbb..",
  ".bb..llllllbbb..",
  "bb....bb....bb..",
  "...........lel..",
  "...........lll..",
  "................",
  "................",
  "................",
];

const MALLET: Frames = [
  MALLET_R,
  patch(MALLET_R, {
    5: "....bbbbbbbbbb..",
    6: "b..bbbbbbbbbbb..",
    7: "bbbbbbbbbbbbbk..",
    9: "bbb..llllllbbb..",
    10: "b.....bb....bb..",
  }),
  patch(MALLET_R, { 3: ".....b.....lel..", 4: "....bb......bb.." }),
];

/* --------------------------------------------------------------- Jag --- */

/* Long and low; a small fin set back; ink bars down the flank; a long upper tail lobe. */
const JAG_BODY: Rows = [R(2, "bbbkbbbkbbbkb"), R(2, "bbkbbbkbbbkbebb"), R(2, "bbbbbbbbbbbbbbb")];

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

const JAG: Frames = [JAG_R, JAG_R_B, patch(JAG_R, { 4: R(1, "bb", 6, "bb"), 5: R(1, "bbb", 5, "bbbbb") })];

/* --------------------------------------------------------------- Nub --- */

/*
 * Small and plump: a blunt round snout with a tall bean eye and a smile; two
 * rounded dorsal fins, barbels, a classic upturned shark tail.
 */
const NUB_R: Rows = [
  R(),
  R(),
  R(),
  R(1, "b", 7, "b"),
  R(1, "bb", 7, "bb"),
  R(2, "b", 4, "b", 6, "bbbb", 10, "bbb"),
  R(2, "bbbbbbbbbbbb"),
  R(3, "bbbbbbbbebb"),
  R(2, "bbbbbbbbbebbb"),
  R(1, "b", 3, "bbllllllllkb"),
  R(0, "b", 4, "bllllllkkb"),
  R(5, "bbbbbbbb"),
  R(8, "bb", 13, "w"),
  R(8, "b", 13, "w"),
  R(),
  R(),
];

const NUB: Frames = [
  NUB_R,
  patch(NUB_R, {
    3: R(7, "b"),
    4: R(0, "b", 7, "bb"),
    5: R(1, "bb", 4, "b", 6, "bbbb", 10, "bbb"),
    9: R(2, "b", 3, "bbllllllllkb"),
    10: R(1, "bb", 4, "bllllllkkb"),
  }),
  patch(NUB_R, { 3: R(1, "b", 6, "b"), 4: R(1, "bb", 5, "bb") }),
];

export const SHARK_VIEWS: Readonly<Record<SharkKind, Frames>> = {
  hunter: GNASH,
  ambusher: MALLET,
  pincer: JAG,
  shy: NUB,
};

/** Frames: A, B (tail swing) and F (the fin-flick). */
export const SHARK_FRAMES = 3;
export const FLICK_FRAME = 2;

function styleFor(p: SpritePalette): MapStyle {
  return { legend: { b: p.base, l: p.light, k: p.ink, e: p.ink, w: p.ink }, outline: p.ink, overlay: "w" };
}

/**
 * Tilt a right-facing map nose-up (or nose-down): each column moves one pixel
 * per `TILT_RUN` columns from the middle, so the head rises and the tail drops.
 */
const TILT_RUN = 5;

export function tiltRows(rows: Rows, tilt: SharkTilt | undefined): Rows {
  if (!tilt) return rows;
  const h = rows.length;
  const w = rows[0]?.length ?? 16;
  const sign = tilt === "up" ? -1 : 1;
  const cells = Array.from({ length: h }, () => new Array<string>(w).fill("."));
  for (let x = 0; x < w; x++) {
    const dy = sign * Math.round((x - (w - 1) / 2) / TILT_RUN);
    for (let y = 0; y < h; y++) {
      const ch = rows[y]?.[x] ?? ".";
      if (ch === ".") continue;
      const ty = y + dy;
      if (ty >= 0 && ty < h) (cells[ty] as string[])[x] = ch;
    }
  }
  return cells.map((r) => r.join(""));
}

function rowsFor(kind: SharkKind, frame: number, tilt: SharkTilt | undefined): Rows {
  const f = Math.max(0, Math.min(2, frame)) as 0 | 1 | 2;
  return tiltRows(SHARK_VIEWS[kind][f], tilt);
}

export function paintShark(kind: SharkKind, facing: SharkFacing, frame: number, tilt?: SharkTilt): PixelBuffer {
  return buildMap(rowsFor(kind, frame, tilt), styleFor(SHARK_PALETTE[kind]), { mirror: facing === "left" });
}

/** The 3×3 dazed eye (D19): a spiral; `l` is the palette's light. */
const SPIRAL: Rows = ["kkk", "klk", "llk"];

/**
 * A dazed shark: its own silhouette in the seafoam palette with spiral eyes
 * (D19). `warn` keeps the spiral eyes but returns to the shark's own colours,
 * the "coming to" flash of the warning.
 */
export function paintDazed(kind: SharkKind, facing: SharkFacing, frame: number, warn: boolean, tilt?: SharkTilt): PixelBuffer {
  const rows = rowsFor(kind, frame % 2, tilt);
  const mirror = facing === "left";
  const p = warn ? SHARK_PALETTE[kind] : DAZED;
  const buf = buildMap(rows, styleFor(p), { mirror });
  const w = rows[0]?.length ?? 16;
  // One spiral per eye: a tall eye (Nub's) is two `e` pixels, spiralled once.
  const eyes = find(rows, "e").filter((e, i, all) => !all.slice(0, i).some((o) => Math.abs(o.x - e.x) <= 1 && Math.abs(o.y - e.y) <= 2));
  for (const eye of eyes) {
    const ex = mirror ? w - 1 - eye.x : eye.x;
    SPIRAL.forEach((line, sy) => {
      for (let sx = 0; sx < 3; sx++) {
        const ch = line[mirror ? 2 - sx : sx];
        const x = ex - 1 + sx;
        const y = eye.y - 1 + sy;
        if (x < 0 || x >= buf.w || buf.data[y * buf.w + x] === null) continue;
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
