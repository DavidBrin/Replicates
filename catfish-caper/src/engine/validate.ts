/**
 * validateMaze — every SPEC §3.9 rule the maze breaks.
 *
 * `parseMaze` has already checked the shape (size, legend, one of each
 * marker); this checks whether the maze is fit to play. It returns every
 * broken rule, each with the tile it is about where there is one, so a maze
 * author sees the whole list at once. An empty list means the maze is valid.
 *
 * Pure: it reads only the `Maze` it is given.
 *
 * Two readings of the SPEC table, fixed here so tests and authors agree:
 * - Quadrants split at column 13 and row 15: left is x < 13, right is x > 13,
 *   top is y < 15, bottom is y >= 15. A catnip ON column 13 is in no quadrant.
 * - "Within 6 BFS tiles" of the cat's start means a distance of 6 or less.
 */
import { DELTA, DIRS, opposite } from "./grid";
import { bfsDistances, cellAt, isCatWater, neighbour, tileIndex } from "./maze";
import type { CellKind, Dir, Maze, MazeIssue, MazeRule, Tile } from "./types";

export const MIN_CRUMBS = 190;
export const MAX_CRUMBS = 260;
export const MIN_START_DISTANCE = 12;
export const CATNIP_START_CLEARANCE = 6;
export const MIN_CURRENT_RUN = 3;
/** The quadrant split (SPEC §3.9 `catnip`). */
export const SPLIT_COLUMN = 13;
export const SPLIT_ROW = 15;

type Report = (rule: MazeRule, message: string, at?: Tile) => void;

export function validateMaze(maze: Maze): MazeIssue[] {
  const issues: MazeIssue[] = [];
  const report: Report = (rule, message, at) => {
    issues.push(at === undefined ? { rule, message } : { rule, message, at });
  };
  checkConnected(maze, report);
  checkDeadEnds(maze, report);
  checkWideOpen(maze, report);
  checkSymmetry(maze, report);
  checkTunnels(maze, report);
  checkDen(maze, report);
  checkStart(maze, report);
  checkCatnip(maze, report);
  checkCrumbCount(maze, report);
  checkCurrents(maze, report);
  checkBridges(maze, report);
  return issues;
}

/* ----------------------------------------------------------- helpers --- */

function tileAt(maze: Maze, index: number): Tile {
  return { x: index % maze.width, y: Math.floor(index / maze.width) };
}

function where(tile: Tile): string {
  return `(${tile.x}, ${tile.y})`;
}

function pathTiles(maze: Maze): Tile[] {
  const out: Tile[] = [];
  maze.cells.forEach((cell, i) => {
    if (cell === "path") out.push(tileAt(maze, i));
  });
  return out;
}

/** The path tiles next to `tile`, counting a tunnel wrap. */
function pathNeighbours(maze: Maze, tile: Tile): Tile[] {
  const out: Tile[] = [];
  for (const dir of DIRS) {
    const next = neighbour(maze, tile, dir);
    if (next !== null && isCatWater(maze, next)) out.push(next);
  }
  return out;
}

/* ------------------------------------------------------------- rules --- */

function checkConnected(maze: Maze, report: Report): void {
  const dist = bfsDistances(maze, maze.catStart, (t) => isCatWater(maze, t));
  for (const tile of pathTiles(maze)) {
    if (dist[tileIndex(maze, tile)] === -1) {
      report("connected", `path tile ${where(tile)} cannot be reached from the cat's start`, tile);
    }
  }
}

function checkDeadEnds(maze: Maze, report: Report): void {
  for (const tile of pathTiles(maze)) {
    const open = pathNeighbours(maze, tile).length;
    if (open < 2) {
      report("deadEnd", `path tile ${where(tile)} has ${open} open neighbour${open === 1 ? "" : "s"}`, tile);
    }
  }
}

function checkWideOpen(maze: Maze, report: Report): void {
  for (let y = 0; y + 1 < maze.height; y++) {
    for (let x = 0; x + 1 < maze.width; x++) {
      const block = [
        { x, y },
        { x: x + 1, y },
        { x, y: y + 1 },
        { x: x + 1, y: y + 1 },
      ];
      if (block.every((t) => isCatWater(maze, t))) {
        report("wideOpen", `2×2 block of open water at ${where({ x, y })}`, { x, y });
      }
    }
  }
}

type Food = "crumb" | "catnip" | null;

function foodAt(maze: Maze, index: number): Food {
  if (maze.catnipTiles.includes(index)) return "catnip";
  if (maze.crumbTiles.includes(index)) return "crumb";
  return null;
}

function mirrorDir(dir: Dir | null): Dir | null {
  if (dir === "left") return "right";
  if (dir === "right") return "left";
  return dir;
}

function checkSymmetry(maze: Maze, report: Report): void {
  const bonus = tileIndex(maze, maze.bonusSpawn);
  for (let y = 0; y < maze.height; y++) {
    // Each pair once; the centre column mirrors itself.
    for (let x = 0; x <= (maze.width - 1) / 2; x++) {
      const mx = maze.width - 1 - x;
      const a = tileIndex(maze, { x, y });
      const b = tileIndex(maze, { x: mx, y });
      const at = { x, y };
      const pair = `${where(at)} and ${where({ x: mx, y })}`;
      if (maze.cells[a] !== maze.cells[b]) {
        report("symmetry", `${pair} differ: ${maze.cells[a]} vs ${maze.cells[b]}`, at);
        continue;
      }
      // The bubble treasure's spawn is exempt: it holds no food by definition.
      if (a !== bonus && b !== bonus && foodAt(maze, a) !== foodAt(maze, b)) {
        report("symmetry", `${pair} hold different food`, at);
      }
      const ca = maze.currents[a] ?? null;
      const cb = maze.currents[b] ?? null;
      if (ca !== mirrorDir(cb)) {
        report("symmetry", `${pair} have currents that do not mirror (${ca ?? "none"} vs ${cb ?? "none"})`, at);
      }
    }
  }
}

function checkTunnels(maze: Maze, report: Report): void {
  const count = maze.tunnelRows.length;
  if (count < 1 || count > 2) {
    report("tunnel", `expected 1 or 2 tunnel rows, found ${count}`);
  }
  for (const y of maze.tunnelRows) {
    for (const x of [0, maze.width - 1]) {
      for (const dy of [-1, 1]) {
        const side = { x, y: y + dy };
        if (cellAt(maze, side) !== "wall") {
          report("tunnel", `tunnel mouth ${where({ x, y })} is open at ${where(side)}`, { x, y });
        }
      }
    }
  }
}

function checkDen(maze: Maze, report: Report): void {
  const { door, doorstep } = maze;
  const inside = { x: 2 * door.x - doorstep.x, y: 2 * door.y - doorstep.y };
  if (cellAt(maze, inside) !== "den") {
    report("den", `the tile behind the door, ${where(inside)}, is not den`, inside);
    return;
  }
  // The door's own sides are part of the den wall.
  const across: Dir[] = door.x === doorstep.x ? ["left", "right"] : ["up", "down"];
  for (const dir of across) {
    const d = DELTA[dir];
    const side = { x: door.x + d.x, y: door.y + d.y };
    if (cellAt(maze, side) !== "wall") {
      report("den", `the door's side ${where(side)} is not wall`, side);
    }
  }
  // Flood the den from just inside the door; every den tile must be in it, and
  // nothing but wall, den or the door may touch it.
  const seen = new Set<number>([tileIndex(maze, inside)]);
  const queue: Tile[] = [inside];
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head] as Tile;
    for (const dir of DIRS) {
      const d = DELTA[dir];
      const next = { x: tile.x + d.x, y: tile.y + d.y };
      const cell: CellKind = cellAt(maze, next);
      if (cell === "den") {
        const i = tileIndex(maze, next);
        if (!seen.has(i)) {
          seen.add(i);
          queue.push(next);
        }
      } else if (cell === "path") {
        report("den", `den tile ${where(tile)} opens onto water at ${where(next)}`, tile);
      } else if (cell === "door" && (next.x !== door.x || next.y !== door.y)) {
        report("den", `den tile ${where(tile)} touches a second door`, tile);
      }
    }
  }
  maze.cells.forEach((cell, i) => {
    if (cell === "den" && !seen.has(i)) {
      const tile = tileAt(maze, i);
      report("den", `den tile ${where(tile)} is not reachable from the door`, tile);
    }
  });
}

function checkStart(maze: Maze, report: Report): void {
  const dist = bfsDistances(maze, maze.catStart, (t) => isCatWater(maze, t));
  const d = dist[tileIndex(maze, maze.doorstep)] as number;
  if (d === -1) {
    report("start", `the doorstep ${where(maze.doorstep)} cannot be reached from the cat's start`, maze.catStart);
  } else if (d < MIN_START_DISTANCE) {
    report("start", `the cat starts ${d} tiles from the doorstep; at least ${MIN_START_DISTANCE} needed`, maze.catStart);
  }
}

function quadrant(tile: Tile): string | null {
  if (tile.x === SPLIT_COLUMN) return null;
  const v = tile.y < SPLIT_ROW ? "top" : "bottom";
  const h = tile.x < SPLIT_COLUMN ? "left" : "right";
  return `${v}-${h}`;
}

function checkCatnip(maze: Maze, report: Report): void {
  const count = maze.catnipTiles.length;
  if (count !== 4) report("catnip", `expected 4 catnip, found ${count}`);
  const dist = bfsDistances(maze, maze.catStart, (t) => isCatWater(maze, t));
  const byQuadrant = new Map<string, number>();
  for (const i of maze.catnipTiles) {
    const tile = tileAt(maze, i);
    const q = quadrant(tile);
    if (q === null) {
      report("catnip", `catnip at ${where(tile)} sits on the centre column, in no quadrant`, tile);
    } else {
      byQuadrant.set(q, (byQuadrant.get(q) ?? 0) + 1);
      if ((byQuadrant.get(q) as number) === 2) report("catnip", `a second catnip in the ${q} quadrant`, tile);
    }
    const d = dist[i] as number;
    if (d !== -1 && d <= CATNIP_START_CLEARANCE) {
      report("catnip", `catnip at ${where(tile)} is ${d} tiles from the cat's start`, tile);
    }
  }
  for (const q of ["top-left", "top-right", "bottom-left", "bottom-right"]) {
    if (!byQuadrant.has(q)) report("catnip", `no catnip in the ${q} quadrant`);
  }
}

function checkCrumbCount(maze: Maze, report: Report): void {
  const n = maze.crumbTiles.length;
  if (n < MIN_CRUMBS || n > MAX_CRUMBS) {
    report("crumbCount", `${n} crumbs; expected ${MIN_CRUMBS}–${MAX_CRUMBS}`);
  }
}

function checkCurrents(maze: Maze, report: Report): void {
  maze.currents.forEach((dir, i) => {
    if (dir === null || dir === undefined) return;
    const tile = tileAt(maze, i);
    // Along the corridor: open water before and after on the flow's axis.
    for (const d of [dir, opposite(dir)]) {
      const next = neighbour(maze, tile, d);
      if (next === null || !isCatWater(maze, next)) {
        report("currents", `current at ${where(tile)} flows ${dir} but ${d} of it is not open water`, tile);
      }
    }
    // Run length: start only from the upstream end of a run, so each run is measured once.
    const back = neighbour(maze, tile, opposite(dir));
    const startsRun = back === null || maze.currents[tileIndex(maze, back)] !== dir;
    if (startsRun) {
      let length = 1;
      let cursor = neighbour(maze, tile, dir);
      while (cursor !== null && maze.currents[tileIndex(maze, cursor)] === dir && length < maze.width) {
        length++;
        cursor = neighbour(maze, cursor, dir);
      }
      if (length < MIN_CURRENT_RUN) {
        report("currents", `current run from ${where(tile)} is ${length} tiles; at least ${MIN_CURRENT_RUN} needed`, tile);
      }
    }
    for (const d of DIRS) {
      const next = neighbour(maze, tile, d);
      if (next !== null && maze.currents[tileIndex(maze, next)] === opposite(dir)) {
        report("currents", `current at ${where(tile)} flows ${dir} beside an opposite current at ${where(next)}`, tile);
      }
    }
  });
}

/**
 * Tarjan's bridge-finding over the path graph (tunnel wrap included), run
 * iteratively so a long corridor cannot overflow the stack.
 */
function checkBridges(maze: Maze, report: Report): void {
  const n = maze.width * maze.height;
  const order = new Array<number>(n).fill(-1);
  const low = new Array<number>(n).fill(0);
  let counter = 0;
  const reported = new Set<string>();

  for (const root of pathTiles(maze)) {
    const r = tileIndex(maze, root);
    if (order[r] !== -1) continue;
    // Each frame: the tile, the edge it came in by (as a tile index), its neighbours, and the next one to visit.
    const stack: { i: number; parent: number; next: Tile[]; k: number; skippedParent: boolean }[] = [];
    order[r] = low[r] = counter++;
    stack.push({ i: r, parent: -1, next: pathNeighbours(maze, root), k: 0, skippedParent: false });
    while (stack.length > 0) {
      const frame = stack[stack.length - 1] as (typeof stack)[number];
      if (frame.k < frame.next.length) {
        const nb = frame.next[frame.k++] as Tile;
        const j = tileIndex(maze, nb);
        // Skip the tree edge back to the parent exactly once (parallel edges, e.g. a 2-wide wrap, still count).
        if (j === frame.parent && !frame.skippedParent) {
          frame.skippedParent = true;
          continue;
        }
        if (order[j] === -1) {
          order[j] = low[j] = counter++;
          stack.push({ i: j, parent: frame.i, next: pathNeighbours(maze, nb), k: 0, skippedParent: false });
        } else {
          low[frame.i] = Math.min(low[frame.i] as number, order[j] as number);
        }
      } else {
        stack.pop();
        const parent = stack[stack.length - 1];
        if (parent !== undefined) {
          low[parent.i] = Math.min(low[parent.i] as number, low[frame.i] as number);
          if ((low[frame.i] as number) > (order[parent.i] as number)) {
            const a = tileAt(maze, parent.i);
            const b = tileAt(maze, frame.i);
            const key = `${parent.i}-${frame.i}`;
            if (!reported.has(key)) {
              reported.add(key);
              report("bridge", `the corridor between ${where(a)} and ${where(b)} lies on no loop`, a);
            }
          }
        }
      }
    }
  }
}
