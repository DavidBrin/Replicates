/**
 * `parseMaze` and the maze queries every other engine module uses (SPEC §3.9).
 *
 * Parsing checks *shape* only: the size, the legend, and that each one-off
 * marker appears exactly once. Whether the maze is any good — connected, free
 * of dead ends, symmetric — is `validateMaze`'s job (`validate.ts`).
 */
import { DELTA, DIRS } from "./grid";
import type { CellKind, Dir, Maze, MazeDef, SharkKind, Tile } from "./types";

export const MAZE_WIDTH = 27;
export const MAZE_HEIGHT = 30;

/** Patrol corners (SPEC §3.4): just outside the maze, one per shark. */
export const PATROL_CORNERS: Readonly<Record<SharkKind, Tile>> = {
  hunter: { x: 1, y: -2 },
  ambusher: { x: 25, y: -2 },
  pincer: { x: 0, y: 31 },
  shy: { x: 26, y: 31 },
};

interface Legend {
  readonly cell: CellKind;
  readonly food?: "crumb" | "catnip";
  readonly current?: Dir;
  readonly slow?: boolean;
}

const LEGEND: Readonly<Record<string, Legend>> = {
  "#": { cell: "wall" },
  ".": { cell: "path", food: "crumb" },
  o: { cell: "path", food: "catnip" },
  " ": { cell: "path" },
  t: { cell: "path", slow: true },
  "<": { cell: "path", food: "crumb", current: "left" },
  ">": { cell: "path", food: "crumb", current: "right" },
  "^": { cell: "path", food: "crumb", current: "up" },
  v: { cell: "path", food: "crumb", current: "down" },
  "-": { cell: "door" },
  D: { cell: "den" },
  "1": { cell: "den" },
  "2": { cell: "den" },
  "3": { cell: "den" },
  H: { cell: "path" },
  C: { cell: "path" },
  B: { cell: "path" },
};

/** Markers that must appear exactly once. */
const SINGLETONS = ["C", "H", "B", "-", "1", "2", "3"] as const;

export function tileIndex(maze: Pick<Maze, "width">, tile: Tile): number {
  return tile.y * maze.width + tile.x;
}

export function inBounds(maze: Pick<Maze, "width" | "height">, tile: Tile): boolean {
  return tile.x >= 0 && tile.y >= 0 && tile.x < maze.width && tile.y < maze.height;
}

export function cellAt(maze: Maze, tile: Tile): CellKind {
  return inBounds(maze, tile) ? (maze.cells[tileIndex(maze, tile)] as CellKind) : "wall";
}

/**
 * The tile one step from `tile` in `dir`. On a tunnel row, stepping off either
 * edge wraps to the other; anywhere else, off the edge is null.
 */
export function neighbour(maze: Maze, tile: Tile, dir: Dir): Tile | null {
  const d = DELTA[dir];
  const next = { x: tile.x + d.x, y: tile.y + d.y };
  if (inBounds(maze, next)) return next;
  if (d.y === 0 && maze.tunnelRows.includes(tile.y)) {
    return { x: (next.x + maze.width) % maze.width, y: next.y };
  }
  return null;
}

/** True where the cat may swim: `path` tiles only (SPEC §3.2). */
export function isCatWater(maze: Maze, tile: Tile): boolean {
  return cellAt(maze, tile) === "path";
}

/** True where a shark in `leaving` / `returning` may swim: path, door, den. */
export function isSharkWater(maze: Maze, tile: Tile): boolean {
  const cell = cellAt(maze, tile);
  return cell === "path" || cell === "door" || cell === "den";
}

/**
 * BFS distance in tiles from `from` to every tile, over the tiles `open`
 * accepts, with tunnel wrap. -1 where unreachable.
 */
export function bfsDistances(maze: Maze, from: Tile, open: (tile: Tile) => boolean): number[] {
  const dist = new Array<number>(maze.width * maze.height).fill(-1);
  if (!inBounds(maze, from) || !open(from)) return dist;
  const queue: Tile[] = [from];
  dist[tileIndex(maze, from)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head] as Tile;
    const d = dist[tileIndex(maze, tile)] as number;
    for (const dir of DIRS) {
      const next = neighbour(maze, tile, dir);
      if (next === null || !open(next)) continue;
      const i = tileIndex(maze, next);
      if (dist[i] !== -1) continue;
      dist[i] = d + 1;
      queue.push(next);
    }
  }
  return dist;
}

function fail(def: MazeDef, row: number, col: number | null, message: string): never {
  const where = col === null ? `row ${row}` : `row ${row}, column ${col}`;
  throw new Error(`maze ${def.id}: ${where}: ${message}`);
}

export function parseMaze(def: MazeDef): Maze {
  if (def.rows.length !== MAZE_HEIGHT) {
    throw new Error(`maze ${def.id}: expected ${MAZE_HEIGHT} rows, found ${def.rows.length}`);
  }
  const cells: CellKind[] = [];
  const crumbTiles: number[] = [];
  const catnipTiles: number[] = [];
  const currents: (Dir | null)[] = [];
  const slowTiles: boolean[] = [];
  const found: Record<string, Tile[]> = {};

  def.rows.forEach((row, y) => {
    // Iterate by code point, not UTF-16 unit, so a stray emoji is one bad column.
    const chars = Array.from(row);
    if (chars.length !== MAZE_WIDTH) fail(def, y, null, `expected ${MAZE_WIDTH} columns, found ${chars.length}`);
    chars.forEach((ch, x) => {
      const entry = LEGEND[ch];
      if (entry === undefined) fail(def, y, x, `unknown character ${JSON.stringify(ch)}`);
      const i = y * MAZE_WIDTH + x;
      cells.push(entry.cell);
      currents.push(entry.current ?? null);
      slowTiles.push(entry.slow ?? false);
      if (entry.food === "crumb") crumbTiles.push(i);
      if (entry.food === "catnip") catnipTiles.push(i);
      if ((SINGLETONS as readonly string[]).includes(ch)) (found[ch] ??= []).push({ x, y });
    });
  });

  for (const marker of SINGLETONS) {
    const at = found[marker] ?? [];
    if (at.length !== 1) {
      throw new Error(`maze ${def.id}: expected exactly one ${JSON.stringify(marker)}, found ${at.length}`);
    }
  }
  const one = (marker: (typeof SINGLETONS)[number]): Tile => (found[marker] as Tile[])[0] as Tile;
  const door = one("-");
  const hunterStart = one("H");
  if (hunterStart.x !== door.x || Math.abs(hunterStart.y - door.y) !== 1) {
    fail(def, hunterStart.y, hunterStart.x, `"H" must sit directly above or below the door "-"`);
  }

  const tunnelRows: number[] = [];
  for (let y = 0; y < MAZE_HEIGHT; y++) {
    const left = cells[y * MAZE_WIDTH] as CellKind;
    const right = cells[y * MAZE_WIDTH + MAZE_WIDTH - 1] as CellKind;
    if (left !== "wall" && right !== "wall") tunnelRows.push(y);
  }

  const partial = {
    id: def.id,
    name: def.name,
    zone: def.zone,
    width: MAZE_WIDTH,
    height: MAZE_HEIGHT,
    cells,
    crumbTiles,
    catnipTiles,
    currents,
    slowTiles,
    tunnelRows,
    catStart: one("C"),
    hunterStart,
    door,
    doorstep: hunterStart,
    denSlots: [one("1"), one("2"), one("3")] as const,
    bonusSpawn: one("B"),
    patrolCorners: PATROL_CORNERS,
    doorDistance: [] as number[],
  } satisfies Maze;

  const doorDistance = bfsDistances(partial, hunterStart, (tile) => isSharkWater(partial, tile));
  return { ...partial, doorDistance };
}
