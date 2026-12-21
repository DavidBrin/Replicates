/**
 * The maze layer (SPEC §8.3, §10): walls plus water, painted once per maze,
 * zone and animation phase into an offscreen surface and blitted whole.
 *
 * Walls are autotiled at the pixel level rather than from a tile set: the
 * wall tiles' union is inset 2 px from every open tile (so a one-tile lane
 * reads 12 px wide and a 16 px actor fits it), the inset shape gets a 1-px
 * outline in the zone's darkest colour, a highlight along its top and left
 * inner edges, a 2-px shaded lip along its bottom and right, and a per-zone
 * texture inside — polyps for coral, fronds for kelp, planks for the wreck,
 * cobbles for the trench. Water is the lane colour with caustic light ticks
 * that shift one pixel every 20 frames over an 8-step ping-pong (lane 02 §2
 * row 1); the five distinct offsets are five cached variants.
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

type Texture = (x: number, y: number, set: WallSet) => string;

/** Kelp: a bed of wavy vertical blades, each with a lit edge and a dark gap. */
const kelp: Texture = (x, y, s) => {
  const blade = Math.floor(x / 4);
  const sway = [0, 0, 1, 1, 1, 0][(y + blade * 2) % 6] as number;
  const u = (x + sway) % 4;
  if (u === 0) return s.shade;
  if (u === 1) return s.light;
  if (u === 3 && (y + blade * 5) % 9 === 0) return s.light;
  return s.base;
};

/** The wreck: hull planks 4 px tall with staggered butt joints and nail heads. */
const planks: Texture = (x, y, s) => {
  const plank = Math.floor(y / 4);
  const yIn = y % 4;
  if (yIn === 3) return s.shade;
  const offset = Math.floor(hash2(plank, 0, 11) * 14);
  const joint = (x + offset) % 14;
  if (joint === 0) return s.shade;
  if (yIn === 1 && (joint === 2 || joint === 12)) return s.dark;
  if (yIn === 0 && joint > 2 && joint < 12 && (x + plank) % 5 === 0) return s.light;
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

/** Coral: round knobs (a small jittered cellular pattern), most with a polyp pit. */
const coral: Texture = (x, y, s) => {
  const me = cellOf(x, y, 5, 41);
  if (cellOf(x + 1, y, 5, 41).owner !== me.owner || cellOf(x, y + 1, 5, 41).owner !== me.owner) return s.shade;
  if (cellOf(x, y - 1, 5, 41).owner !== me.owner) return s.light;
  if (Math.round(me.px) === x && Math.round(me.py) === y && hash2(me.owner, 0, 43) < 0.75) return s.dark;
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
  const colours = new Array<string | null>(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      let c: string;
      if (edge(x, y)) c = set.dark;
      else if (edge(x, y - 1) || edge(x - 1, y)) c = set.light;
      else if (edge(x, y + 1) || edge(x, y + 2) || edge(x + 1, y)) c = set.shade;
      else c = texture(x, y, set);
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
 * The caustic tick pattern over one 8×8 tile ('c' light, 'm' mid); each
 * tile picks one of two rows-offsets by hash so the grid does not show.
 */
const CAUSTIC: readonly string[] = [
  "........",
  ".cc.....",
  "........",
  "........",
  "........",
  "....m...",
  "........",
  "........",
];

function waterColour(maze: Maze, zone: ZoneId, x: number, y: number, phase: number): string {
  const water = WATER[zone];
  const tx = Math.floor(x / TILE_PX);
  const ty = Math.floor(y / TILE_PX);
  let cell = cellAt(maze, tx, ty);
  if (cell === "wall") {
    // The 2-px margin inside a wall tile takes the colour of the water it borders.
    const lx = x % TILE_PX;
    const ly = y % TILE_PX;
    const near: Cell[] = [];
    if (lx < 2) near.push(cellAt(maze, tx - 1, ty));
    if (lx > 5) near.push(cellAt(maze, tx + 1, ty));
    if (ly < 2) near.push(cellAt(maze, tx, ty - 1));
    if (ly > 5) near.push(cellAt(maze, tx, ty + 1));
    cell = near.includes("den") ? "den" : "path";
  }
  if (cell === "den") return water.abyss;
  const slow = tx >= 0 && tx < maze.width && maze.slowTiles[ty * maze.width + tx] === true;
  if (slow) return water.abyss;
  const variant = Math.floor(hash2(tx, ty, 31) * 3) * 3;
  const row = CAUSTIC[(y + variant) % 8] as string;
  const ch = row[(((x - phase) % 8) + 8) % 8];
  if (ch === "c") return water.caustic;
  if (ch === "m") return water.mid;
  return water.lane;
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
