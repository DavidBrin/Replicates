/**
 * Motion arithmetic shared by the cat, the sharks and the bubble treasure
 * (SPEC §3.1): the integer speed carry, the current factor, tunnel wrap and the
 * "next tile centre ahead" bookkeeping every steering decision hangs off.
 *
 * Conventions:
 * - An actor exactly on a tile centre has already made that centre's decision,
 *   so the next centre "ahead" of it is the following tile's.
 * - Positions are always wrapped into the board, so `tileOf` never sees a
 *   negative or out-of-range coordinate.
 */
import { isHorizontal, opposite, tileOf } from "./grid";
import { neighbour } from "./maze";
import { RULES } from "./tuning";
import { HALF_TILE, UNITS_PER_TILE, type Dir, type Maze, type Point, type Tile } from "./types";

/** One tick of speed at `percent`% of BASE: the units to move and the carry to keep. */
export function advanceCarry(carry: number, percent: number): { move: number; carry: number } {
  const total = carry + RULES.baseUnitsPerTick * percent;
  const move = Math.floor(total / 100);
  return { move, carry: total - 100 * move };
}

/** The current flowing through `tile`, or null for still water. */
export function currentAt(maze: Maze, tile: Tile): Dir | null {
  return maze.currents[tile.y * maze.width + tile.x] ?? null;
}

/**
 * The effective speed (SPEC §3.1): the base percentage × 1.25 with the tile's
 * current, × 0.75 against it, × 1 across it or in still water, rounded.
 */
export function withCurrent(maze: Maze, tile: Tile, dir: Dir, basePercent: number): number {
  const current = currentAt(maze, tile);
  if (current === dir) return Math.round((basePercent * RULES.currentWithPercent) / 100);
  if (current !== null && current === opposite(dir)) return Math.round((basePercent * RULES.currentAgainstPercent) / 100);
  return basePercent;
}

/** The board width in units: a position's `x` always lies in `[0, boardWidth)`. */
export function boardWidth(maze: Maze): number {
  return maze.width * UNITS_PER_TILE;
}

/** Wraps `x` across the tunnel (SPEC §3.1). Only tunnel rows ever let `x` leave the board. */
export function wrapPoint(maze: Maze, p: Point): Point {
  const w = boardWidth(maze);
  if (p.x < 0) return { x: p.x + w, y: p.y };
  if (p.x >= w) return { x: p.x - w, y: p.y };
  return p;
}

/** Signed step along an axis: +1 for right/down, −1 for left/up. */
export function sign(dir: Dir): 1 | -1 {
  return dir === "right" || dir === "down" ? 1 : -1;
}

/** The coordinate a heading moves along. */
export function along(p: Point, dir: Dir): number {
  return isHorizontal(dir) ? p.x : p.y;
}

/** `p` with its coordinate along `dir`'s axis replaced. */
export function withAlong(p: Point, dir: Dir, value: number): Point {
  return isHorizontal(dir) ? { x: value, y: p.y } : { x: p.x, y: value };
}

/** How far `p` is past its tile's centre along `dir` (negative: still short of it). */
export function offsetPastCentre(p: Point, dir: Dir): number {
  const a = along(p, dir);
  const centre = Math.floor(a / UNITS_PER_TILE) * UNITS_PER_TILE + HALF_TILE;
  return (a - centre) * sign(dir);
}

/** Units from `p` to the next tile centre ahead along `dir` (in (0, 480]; a centre `p` sits on is behind it). */
export function distanceToNextCentre(p: Point, dir: Dir): number {
  const offset = offsetPastCentre(p, dir);
  return offset < 0 ? -offset : UNITS_PER_TILE - offset;
}

/** The tile whose centre `p` reaches next moving along `dir`, or null off a non-tunnel edge. */
export function nextCentreTile(maze: Maze, p: Point, dir: Dir): Tile | null {
  const tile = tileOf(p);
  return offsetPastCentre(p, dir) < 0 ? tile : neighbour(maze, tile, dir);
}

/** Moves `p` by `units` along `dir`, wrapping through a tunnel. */
export function moveAlong(maze: Maze, p: Point, dir: Dir, units: number): Point {
  return wrapPoint(maze, withAlong(p, dir, along(p, dir) + sign(dir) * units));
}

/** Squared centre distance in units, measured across the wrap on a tunnel row (SPEC §3.3). */
export function centreDistanceSq(maze: Maze, a: Point, b: Point): number {
  let dx = Math.abs(a.x - b.x);
  const row = Math.floor(a.y / UNITS_PER_TILE);
  if (maze.tunnelRows.includes(row)) dx = Math.min(dx, boardWidth(maze) - dx);
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}
