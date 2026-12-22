/**
 * The maze layer (SPEC §8.3, §10): walls plus water, painted once per maze,
 * zone and animation phase into an offscreen surface and blitted whole.
 *
 * Walls are autotiled at the pixel level rather than from a tile set: the
 * wall tiles' union is inset 2 px from every open tile (so a one-tile lane
 * reads 12 px wide and a 16 px actor fits it), the inset shape gets a 1-px
 * outline in the zone's darkest colour, a highlight along its top and left
 * inner edges, a 2-px shaded lip along its bottom and right, and a per-zone
 * texture inside — polyp beads and sprigs for coral, fronds for kelp, planks for the wreck,
 * cobbles for the trench. Water is the calm lane colour with sparse ticks that
 * shift one pixel every 20 frames over an 8-step ping-pong (lane 02 §2 row
 * 1); the five distinct offsets are five cached variants. The den is a dark
 * cave with a rim and a pebble floor.
 */
import type { Maze, ZoneId } from "@/engine";

import { DOOR, WALLS, WATER, WHITE, fadeHex, type WallSet } from "./palette";
import { createBuffer, hash2, onCacheReset, toSurface, type PixelBuffer, type Surface } from "./pixels";
import { TILE_PX } from "./scene";

export const LAYER_W = 27 * TILE_PX;
export const LAYER_H = 30 * TILE_PX;

/** The ping-pong caustic offsets, one per 20-frame step (SPEC §8.3). */
const CAUSTIC_OFFSETS = [0, 1, 2, 3, 4, 3, 2, 1] as const;

export function causticPhase(frame: number): number {
  return CAUSTIC_OFFSETS[Math.floor(Math.max(0, frame) / 20) % 8] as number;
}

/* ------------------------------------------------------------- walls --- */

type Cell = "wall" | "path" | "door" | "den";

function cellAt(maze: Maze, tx: number, ty: number): Cell {
  if (ty < 0 || ty >= maze.height) return "wall";
  if (tx < 0 || tx >= maze.width) {
    // Off the side of a tunnel row is open water; anywhere else, rock.
    return maze.tunnelRows.includes(ty) ? "path" : "wall";
  }
  return maze.cells[ty * maze.width + tx] as Cell;
}

/** True where pixel (x, y) of the layer lies inside a wall tile. */
function inWallTile(maze: Maze, x: number, y: number): boolean {
  return cellAt(maze, Math.floor(x / TILE_PX), Math.floor(y / TILE_PX)) === "wall";
}

/** The 2-px inset: a pixel is solid when its whole rounded 5×5 neighbourhood is wall. */
function solidMask(maze: Maze): Uint8Array {
  const mask = new Uint8Array(LAYER_W * LAYER_H);
  for (let y = 0; y < LAYER_H; y++) {
    for (let x = 0; x < LAYER_W; x++) {
      if (!inWallTile(maze, x, y)) continue;
      let solid = true;
      for (let dy = -2; dy <= 2 && solid; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
          if (!inWallTile(maze, x + dx, y + dy)) {
            solid = false;
            break;
          }
        }
      }
      if (solid) mask[y * LAYER_W + x] = 1;
    }
  }
  return mask;
}

/**
 * A zone's wall interior. `depth(x, y)` is how far (up to 8 px) that pixel is
 * from the nearest wall edge, so a texture can keep motifs off thin walls.
 */
type Texture = (x: number, y: number, set: WallSet, depth: (x: number, y: number) => number) => string;

/** Kelp: broad, gently swaying blades — a shaded gap between them and a lit edge in segments. */
const kelp: Texture = (x, y, s) => {
  const blade = Math.floor(x / 6);
  const sway = [0, 0, 0, 1, 1, 1][(Math.floor(y / 2) + blade) % 6] as number;
  const u = (x + sway) % 6;
  if (u === 0) return s.shade;
  if (u === 1 && (y + blade * 5) % 10 < 6) return s.light;
  return s.base;
};

/** The wreck: long hull planks 5 px tall, a seam below each, butt joints far apart with a nail beside each. */
const planks: Texture = (x, y, s) => {
  const plank = Math.floor(y / 5);
  const yIn = y % 5;
  if (yIn === 4) return s.shade;
  const offset = Math.floor(hash2(plank, 0, 11) * 22);
  const joint = (x + offset) % 22;
  if (joint === 0) return s.shade;
  if (yIn === 1 && (joint === 2 || joint === 20)) return s.dark;
  return s.base;
};

/** The trench: rounded cobbles (a jittered Voronoi), seams shaded, tops lit. */
interface Cellular {
  /** A stable id for the cell that owns (x, y). */
  readonly owner: number;
  /** The cell's seed point. */
  readonly px: number;
  readonly py: number;
}

function cellOf(x: number, y: number, size: number, salt: number): Cellular {
  const gx = Math.floor(x / size);
  const gy = Math.floor(y / size);
  let best = Infinity;
  let found: Cellular = { owner: 0, px: 0, py: 0 };
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i;
      const cy = gy + j;
      const px = cx * size + 1 + hash2(cx, cy, salt) * (size - 2);
      const py = cy * size + 1 + hash2(cx, cy, salt + 1) * (size - 2);
      const d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < best) {
        best = d;
        found = { owner: (cx & 0xffff) * 65536 + (cy & 0xffff), px, py };
      }
    }
  }
  return found;
}

function cobbleOwner(x: number, y: number): number {
  return cellOf(x, y, 6, 21).owner;
}

/*
 * Coral (D22): clean cartoon coral rather than speckle — a flat mid-tone fill
 * with a few deliberate details: polyp beads (a lit pixel over a shaded one)
 * on a loose jittered grid, and on deep blocks an occasional branching coral
 * sprig, lit, with a shaded drop to its lower right.
 */
const SPRIG: readonly string[] = ["l...l", "l.l.l", ".lll.", "..l..", "..l.."];

function sprigAt(x: number, y: number, depth: (x: number, y: number) => number): boolean {
  const cell = 14;
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  if (hash2(gx, gy, 45) > 0.55) return false;
  const ox = gx * cell + 3 + Math.floor(hash2(gx, gy, 46) * (cell - 9));
  const oy = gy * cell + 3 + Math.floor(hash2(gx, gy, 47) * (cell - 9));
  const lx = x - ox;
  const ly = y - oy;
  if (lx < 0 || ly < 0 || lx > 4 || ly > 4) return false;
  if (SPRIG[ly]?.[lx] !== "l") return false;
  // The whole sprig must sit well inside the wall.
  return depth(ox + 2, oy + 2) >= 5;
}

function polypAt(x: number, y: number): boolean {
  const cell = 7;
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  if (hash2(gx, gy, 41) > 0.4) return false;
  return x === gx * cell + 1 + Math.floor(hash2(gx, gy, 42) * 5) && y === gy * cell + 1 + Math.floor(hash2(gx, gy, 43) * 5);
}

const coral: Texture = (x, y, s, depth) => {
  if (sprigAt(x, y, depth)) return s.light;
  if (sprigAt(x - 1, y - 1, depth)) return s.shade;
  if (depth(x, y) < 3) return s.base;
  if (polypAt(x, y)) return s.light;
  if (polypAt(x, y - 1)) return s.shade;
  return s.base;
};

const cobbles: Texture = (x, y, s) => {
  const me = cobbleOwner(x, y);
  if (cobbleOwner(x + 1, y) !== me || cobbleOwner(x, y + 1) !== me) return s.shade;
  if (cobbleOwner(x, y - 1) !== me || cobbleOwner(x - 1, y) !== me) return s.light;
  return s.base;
};

const TEXTURES: Readonly<Record<ZoneId, Texture>> = {
  shallows: coral,
  kelp,
  wreck: planks,
  trench: cobbles,
};

interface WallPixels {
  /** Per pixel: a wall colour, or null for water. */
  readonly colours: (string | null)[];
}

/**
 * Colour every solid pixel of a w×h region: outline, lit top/left rim,
 * shaded 2-px bottom/right lip, then the zone texture. `at` answers
 * "solid?" for any pixel, including outside the region (so edges that
 * continue off-canvas get no outline).
 */
function classifyWalls(
  w: number,
  h: number,
  at: (x: number, y: number) => boolean,
  zone: ZoneId,
  set: WallSet,
): (string | null)[] {
  const edge = (x: number, y: number) =>
    at(x, y) && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1));
  const texture = TEXTURES[zone];
  const depth = (x: number, y: number): number => {
    let d = 0;
    while (d < 8 && at(x - d, y) && at(x + d, y) && at(x, y - d) && at(x, y + d)) d++;
    return d;
  };
  const colours = new Array<string | null>(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      let c: string;
      if (edge(x, y)) c = set.dark;
      else if (edge(x, y - 1) || edge(x - 1, y)) c = set.light;
      else if (edge(x, y + 1) || edge(x, y + 2) || edge(x + 1, y)) c = set.shade;
      else c = texture(x, y, set, depth);
      colours[y * w + x] = c;
    }
  }
  return colours;
}

function paintWalls(maze: Maze, zone: ZoneId, set: WallSet): WallPixels {
  const mask = solidMask(maze);
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < LAYER_W && y < LAYER_H ? mask[y * LAYER_W + x] === 1 : inWallTile(maze, x, y);
  return { colours: classifyWalls(LAYER_W, LAYER_H, at, zone, set) };
}

/** A horizontal band of a zone's wall, open on one side (the zone card's edges). */
export function paintWallBand(zone: ZoneId, w: number, h: number, open: "top" | "bottom"): PixelBuffer {
  // Solid everywhere on the closed side, so only the open edge gets an outline.
  const at = (_x: number, y: number) => (open === "bottom" ? y < h : y >= 0);
  const buf = createBuffer(w, h);
  const colours = classifyWalls(w, h, at, zone, WALLS[zone]);
  colours.forEach((c, i) => (buf.data[i] = c));
  return buf;
}

/* ------------------------------------------------------------- water --- */

/**
 * Calm lane water: most tiles are the flat lane colour; about one tile in
 * four carries a single 2-px tick in the mid blue, and one in sixteen a
 * caustic glint instead. The ticks drift with the ping-pong phase.
 */
function tickAt(tx: number, ty: number): { x: number; y: number; glint: boolean } | null {
  const roll = hash2(tx, ty, 31);
  if (roll >= 0.25) return null;
  return { x: Math.floor(hash2(tx, ty, 32) * 4), y: 1 + Math.floor(hash2(tx, ty, 33) * 2) * 5, glint: roll < 0.06 };
}

/** The cell a layer pixel belongs to: a wall tile's 2-px margin takes the cell it borders. */
function waterCell(maze: Maze, x: number, y: number): Cell {
  const tx = Math.floor(x / TILE_PX);
  const ty = Math.floor(y / TILE_PX);
  const cell = cellAt(maze, tx, ty);
  if (cell !== "wall") return cell;
  const lx = x % TILE_PX;
  const ly = y % TILE_PX;
  const near: Cell[] = [];
  if (lx < 2) near.push(cellAt(maze, tx - 1, ty));
  if (lx > 5) near.push(cellAt(maze, tx + 1, ty));
  if (ly < 2) near.push(cellAt(maze, tx, ty - 1));
  if (ly > 5) near.push(cellAt(maze, tx, ty + 1));
  return near.includes("den") ? "den" : "path";
}

function waterColour(maze: Maze, zone: ZoneId, x: number, y: number, phase: number): string {
  const water = WATER[zone];
  const tx = Math.floor(x / TILE_PX);
  const ty = Math.floor(y / TILE_PX);
  const cell = waterCell(maze, x, y);
  if (cell === "den") return water.abyss;
  const slow = tx >= 0 && tx < maze.width && maze.slowTiles[ty * maze.width + tx] === true;
  if (slow) return water.abyss;
  const tick = cellAt(maze, tx, ty) === "wall" ? null : tickAt(tx, ty);
  if (!tick) return water.lane;
  const lx = (((x - phase) % TILE_PX) + TILE_PX) % TILE_PX;
  const ly = y % TILE_PX;
  if (ly === tick.y && (lx === tick.x || lx === tick.x + 1)) return tick.glint ? water.caustic : water.mid;
  return water.lane;
}

/**
 * The den (D23): a dark cave rather than a flat box. Its inside edge gets a
 * 1-px rim in the lane blue, and its floor a low bank of pebbles in the mid
 * blue, so the sharks waiting inside sit on something.
 */
function paintDen(maze: Maze, zone: ZoneId, buf: PixelBuffer, walls: WallPixels): void {
  const water = WATER[zone];
  const isDen = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < LAYER_W && y < LAYER_H && walls.colours[y * LAYER_W + x] === null && waterCell(maze, x, y) === "den";
  for (let y = 0; y < LAYER_H; y++) {
    for (let x = 0; x < LAYER_W; x++) {
      if (!isDen(x, y)) continue;
      let c: string = water.abyss;
      if (!isDen(x - 1, y) || !isDen(x + 1, y) || !isDen(x, y - 1)) c = water.lane;
      else {
        // Distance to the den floor below this pixel.
        let d = 0;
        while (isDen(x, y + d + 1)) d++;
        const bank = 1 + (hash2(Math.floor(x / 3), 0, 51) < 0.5 ? 1 : 0) + (hash2(Math.floor(x / 5), 1, 51) < 0.3 ? 1 : 0);
        if (d < bank) c = d === bank - 1 ? water.mid : water.lane;
      }
      buf.data[y * LAYER_W + x] = c;
    }
  }
}

/* ------------------------------------------------------------- layer --- */

export interface LayerOptions {
  /** Caustic offset 0..4 (`causticPhase(frame)`). */
  readonly phase: number;
  /** 0 = the zone's own walls; 1..4 = stepped toward white (the level-clear flash). */
  readonly flash: number;
}

const wallCache = new Map<string, WallPixels>();
const layerCache = new Map<string, Surface>();
onCacheReset(() => {
  wallCache.clear();
  layerCache.clear();
});

function wallsFor(maze: Maze, zone: ZoneId, flash: number): WallPixels {
  const key = `${maze.id}|${zone}|${flash}`;
  let walls = wallCache.get(key);
  if (!walls) {
    const base = WALLS[zone];
    const set: WallSet =
      flash > 0
        ? {
            light: fadeHex(base.light, WHITE, flash),
            base: fadeHex(base.base, WHITE, flash),
            shade: fadeHex(base.shade, WHITE, flash),
            dark: fadeHex(base.dark, WHITE, Math.min(2, flash)),
          }
        : base;
    walls = paintWalls(maze, zone, set);
    if (wallCache.size > 24) wallCache.clear();
    wallCache.set(key, walls);
  }
  return walls;
}

/** The whole layer as pixels (also used by tests and the gallery). */
export function paintMazeLayer(maze: Maze, zone: ZoneId, options: LayerOptions): PixelBuffer {
  const walls = wallsFor(maze, zone, options.flash);
  const buf = createBuffer(LAYER_W, LAYER_H);
  for (let y = 0; y < LAYER_H; y++) {
    for (let x = 0; x < LAYER_W; x++) {
      const i = y * LAYER_W + x;
      buf.data[i] = walls.colours[i] ?? waterColour(maze, zone, x, y, options.phase);
    }
  }
  paintDen(maze, zone, buf, walls);
  // The den door: a 2-px bar in UI teal across the door tile and its margins.
  const door = maze.door;
  for (let x = door.x * TILE_PX - 2; x < door.x * TILE_PX + TILE_PX + 2; x++) {
    for (const dy of [3, 4]) {
      const y = door.y * TILE_PX + dy;
      if (buf.data[y * LAYER_W + x] !== undefined && walls.colours[y * LAYER_W + x] === null) {
        buf.data[y * LAYER_W + x] = DOOR;
      }
    }
  }
  return buf;
}

/** The cached surface for one maze, zone, caustic phase and flash step. */
export function mazeLayer(maze: Maze, zone: ZoneId, options: LayerOptions): Surface {
  const key = `${maze.id}|${zone}|${options.phase}|${options.flash}`;
  let s = layerCache.get(key);
  if (!s) {
    s = toSurface(paintMazeLayer(maze, zone, options));
    if (layerCache.size > 24) layerCache.clear();
    layerCache.set(key, s);
  }
  return s;
}
