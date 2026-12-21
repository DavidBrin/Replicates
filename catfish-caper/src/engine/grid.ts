/**
 * Direction and tile arithmetic shared by every engine module (SPEC §3.1).
 * Pure functions over plain data; no state.
 */
import { HALF_TILE, UNITS_PER_TILE, type Dir, type Point, type Tile } from "./types";

/** The order ties are broken in (SPEC §3.4): up, left, down, right. */
export const DIRS: readonly Dir[] = ["up", "left", "down", "right"];

export const DELTA: Readonly<Record<Dir, Tile>> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Readonly<Record<Dir, Dir>> = { up: "down", down: "up", left: "right", right: "left" };

export function opposite(dir: Dir): Dir {
  return OPPOSITE[dir];
}

export function isHorizontal(dir: Dir): boolean {
  return dir === "left" || dir === "right";
}

export function isPerpendicular(a: Dir, b: Dir): boolean {
  return isHorizontal(a) !== isHorizontal(b);
}

/** The tile whose square contains `point`. */
export function tileOf(point: Point): Tile {
  return { x: Math.floor(point.x / UNITS_PER_TILE), y: Math.floor(point.y / UNITS_PER_TILE) };
}

/** The centre of `tile`, in units. */
export function tileCentre(tile: Tile): Point {
  return { x: tile.x * UNITS_PER_TILE + HALF_TILE, y: tile.y * UNITS_PER_TILE + HALF_TILE };
}

export function sameTile(a: Tile, b: Tile): boolean {
  return a.x === b.x && a.y === b.y;
}

export function addTile(a: Tile, b: Tile, scale = 1): Tile {
  return { x: a.x + b.x * scale, y: a.y + b.y * scale };
}

/** Squared Euclidean distance between two tiles (SPEC §3.4 compares these). */
export function distanceSq(a: Tile, b: Tile): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}
