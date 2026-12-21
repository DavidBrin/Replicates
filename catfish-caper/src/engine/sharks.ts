/**
 * The four sharks (SPEC §3.4, §3.6, §3.8): targets, one-tile-ahead steering,
 * forced reversals, the trip home and the walk out of the den.
 *
 * Steering model. `planned` is always the heading a shark will take at the
 * next tile centre it reaches. On reaching a centre it takes `planned`, then
 * plans the exit from the tile after it. Because a decision is only ever made
 * at a centre, an active shark always sits on a lane's centreline, and its
 * heading never changes mid-tile except by a forced reversal along the lane.
 */
import { DELTA, DIRS, distanceSq, opposite, sameTile, tileCentre, tileOf } from "./grid";
import { cellAt, isCatWater, isSharkWater, neighbour, tileIndex } from "./maze";
import {
  advanceCarry,
  distanceToNextCentre,
  moveAlong,
  nextCentreTile,
  offsetPastCentre,
  withCurrent,
} from "./movement";
import { pick } from "./prng";
import { RULES } from "./tuning";
import type { Dir, InkCloud, Maze, SharkStatus, Tile } from "./types";
import type { Ctx, MutableShark, World } from "./world";

/** Tiles a shark in `status` may swim (SPEC §3.4): active sharks keep to path; the den's traffic may use door and den. */
export function isOpenFor(maze: Maze, status: SharkStatus, tile: Tile | null): tile is Tile {
  if (tile === null) return false;
  return status === "active" ? isCatWater(maze, tile) : isSharkWater(maze, tile);
}

/** The heading from the doorstep into the door. */
export function towardDoor(maze: Maze): Dir {
  return maze.door.y > maze.doorstep.y ? "down" : "up";
}

/** The heading a shark leaves the doorstep on: left, unless the maze walls it (SPEC §3.8). */
export function releaseHeading(maze: Maze): Dir {
  const options: Dir[] = ["left", "right", opposite(towardDoor(maze))];
  return options.find((d) => isCatWater(maze, neighbour(maze, maze.doorstep, d) ?? { x: -1, y: -1 })) ?? "left";
}

/** True when the ink cloud covers `tile`: a path tile within Manhattan distance 2 (SPEC §3.7). */
export function inkCovers(maze: Maze, ink: InkCloud | null, tile: Tile): boolean {
  if (ink === null) return false;
  const reach = Math.abs(tile.x - ink.tile.x) + Math.abs(tile.y - ink.tile.y);
  return reach <= RULES.inkReach && cellAt(maze, tile) === "path";
}

function clampToMaze(maze: Maze, t: Tile): Tile {
  return {
    x: Math.min(maze.width - 1, Math.max(0, t.x)),
    y: Math.min(maze.height - 1, Math.max(0, t.y)),
  };
}

/** Rounds half away from zero, so the Pincer's reflection is the same on every side of the cat. */
function roundHalfAway(v: number): number {
  return Math.sign(v) * Math.floor(Math.abs(v) + 0.5);
}

/** The tile an active, clear-headed shark steers toward (SPEC §3.4). */
export function targetFor(world: World, maze: Maze, shark: MutableShark): Tile {
  if (world.wave.mode === "patrol") return maze.patrolCorners[shark.kind];
  const cat = tileOf(world.cat.pos);
  const d = DELTA[world.cat.dir];
  switch (shark.kind) {
    case "hunter":
      return cat;
    case "ambusher": {
      let t = clampToMaze(maze, { x: cat.x + RULES.ambusherLead * d.x, y: cat.y + RULES.ambusherLead * d.y });
      for (let i = 0; i < RULES.ambusherLead && cellAt(maze, t) === "wall" && !sameTile(t, cat); i++) {
        t = { x: t.x - d.x, y: t.y - d.y };
      }
      return t;
    }
    case "pincer": {
      const hunter = world.sharks.find((s) => s.kind === "hunter");
      const h = hunter === undefined ? cat : tileOf(hunter.pos);
      const k = RULES.pincerScaleNum / RULES.pincerScaleDen;
      return clampToMaze(maze, {
        x: cat.x + roundHalfAway((cat.x - h.x) * k),
        y: cat.y + roundHalfAway((cat.y - h.y) * k),
      });
    }
    case "shy": {
      const r = RULES.shyRadius;
      return distanceSq(tileOf(shark.pos), cat) > r * r ? cat : maze.patrolCorners.shy;
    }
  }
}

/**
 * The exit a shark heading `dir` will take from tile `from` (SPEC §3.4 "Plan"):
 * never the reverse of `dir` unless nothing else is open.
 */
export function planExit(world: World, ctx: Ctx, shark: MutableShark, from: Tile, dir: Dir): Dir {
  const maze = ctx.maze;
  const back = opposite(dir);
  const candidates = DIRS.filter((d) => d !== back && isOpenFor(maze, shark.status, neighbour(maze, from, d)));
  if (candidates.length === 0) return back;
  if (candidates.length === 1) return candidates[0] as Dir;

  if (shark.status === "returning") {
    let best = candidates[0] as Dir;
    let bestDistance = Infinity;
    for (const d of candidates) {
      const raw = maze.doorDistance[tileIndex(maze, neighbour(maze, from, d) as Tile)] ?? -1;
      const distance = raw < 0 ? Infinity : raw;
      if (distance < bestDistance) {
        best = d;
        bestDistance = distance;
      }
    }
    return best;
  }

  if (shark.dazed || shark.blind) {
    const r = pick(world.rng, candidates);
    world.rng = r.seed;
    return r.value as Dir;
  }

  const target = targetFor(world, maze, shark);
  let best = candidates[0] as Dir;
  let bestDistance = Infinity;
  for (const d of candidates) {
    const distance = distanceSq(neighbour(maze, from, d) as Tile, target);
    if (distance < bestDistance) {
      best = d;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * A forced reversal (SPEC §3.4): the heading flips and the shark replans for
 * the next centre it will now reach. A shark sitting exactly on a centre has
 * already left the way it came, so it re-decides there instead, excluding the
 * way it was about to go.
 */
export function reverseNow(world: World, ctx: Ctx, shark: MutableShark): void {
  const maze = ctx.maze;
  shark.reverse = false;
  shark.flick = 0;
  if (offsetPastCentre(shark.pos, shark.dir) === 0) {
    const here = tileOf(shark.pos);
    shark.dir = planExit(world, ctx, shark, here, opposite(shark.dir));
    const next = neighbour(maze, here, shark.dir);
    shark.planned = isOpenFor(maze, shark.status, next) ? planExit(world, ctx, shark, next, shark.dir) : opposite(shark.dir);
    return;
  }
  shark.dir = opposite(shark.dir);
  const next = nextCentreTile(maze, shark.pos, shark.dir);
  shark.planned = next === null ? opposite(shark.dir) : planExit(world, ctx, shark, next, shark.dir);
}

/** Starts or restarts a daze (SPEC §3.6, D18). */
export function startDaze(world: World, ctx: Ctx): void {
  world.daze = { ticksLeft: ctx.tuning.dazeTicks, chain: 0 };
  for (const shark of world.sharks) {
    if (shark.status === "returning") continue;
    shark.dazed = true;
    if (shark.status === "active") reverseNow(world, ctx, shark);
  }
}

/** The shark's base speed for its state, then the current factor (SPEC §3.1, §3.11). */
export function sharkPercent(world: World, ctx: Ctx, shark: MutableShark): number {
  const { maze, tuning } = ctx;
  switch (shark.status) {
    case "den":
      return 0;
    case "returning":
      return tuning.sharkReturnSpeed;
    case "leaving":
      return shark.dazed ? tuning.sharkDazedSpeed : RULES.leaveSpeed;
    case "active": {
      const tile = tileOf(shark.pos);
      let base: number;
      if (maze.slowTiles[tileIndex(maze, tile)]) base = tuning.sharkSlowSpeed;
      else if (shark.dazed || shark.blind) base = tuning.sharkDazedSpeed;
      else if (shark.kind === "hunter" && world.frenzy === 2) base = tuning.frenzy2Speed;
      else if (shark.kind === "hunter" && world.frenzy === 1) base = tuning.frenzy1Speed;
      else base = tuning.sharkSpeed;
      return withCurrent(maze, tile, shark.dir, base);
    }
  }
}

/** On reaching the centre of `here`: take the planned heading, then plan the next tile's exit. */
function arriveAtCentre(world: World, ctx: Ctx, shark: MutableShark, here: Tile): boolean {
  const maze = ctx.maze;
  let dir = shark.planned ?? shark.dir;
  if (!isOpenFor(maze, shark.status, neighbour(maze, here, dir))) dir = planExit(world, ctx, shark, here, shark.dir);
  const next = neighbour(maze, here, dir);
  if (!isOpenFor(maze, shark.status, next)) return false; // boxed in: only possible on a broken maze
  shark.dir = dir;
  shark.planned = planExit(world, ctx, shark, next, dir);
  return true;
}

/** Moves a shark that steers by tile centres (active, or returning outside the den). */
function steerMove(world: World, ctx: Ctx, shark: MutableShark, units: number): void {
  const maze = ctx.maze;
  let rem = units;
  const doorstep = tileCentre(maze.doorstep);
  if (shark.status === "returning" && shark.pos.x === doorstep.x && shark.pos.y === doorstep.y) {
    // Eaten exactly on the doorstep's centre: it is already home's front door.
    shark.dir = towardDoor(maze);
    shark.planned = null;
    homeMove(ctx, shark, rem);
    return;
  }
  // A step is at most a fraction of a tile, so two centres are never crossed in one tick;
  // the bound only guards against a broken maze.
  for (let guard = 0; guard < 3 && rem > 0; guard++) {
    const dist = distanceToNextCentre(shark.pos, shark.dir);
    if (dist > rem) {
      shark.pos = moveAlong(maze, shark.pos, shark.dir, rem);
      return;
    }
    shark.pos = moveAlong(maze, shark.pos, shark.dir, dist);
    rem -= dist;
    const here = tileOf(shark.pos);
    if (shark.status === "returning" && sameTile(here, maze.doorstep)) {
      shark.dir = towardDoor(maze);
      shark.planned = null;
      homeMove(ctx, shark, rem);
      return;
    }
    if (!arriveAtCentre(world, ctx, shark, here)) return;
  }
}

/** Steps `value` toward `goal` by at most `rem`; returns the new value and what is left of `rem`. */
function approach(value: number, goal: number, rem: number): { value: number; rem: number } {
  const gap = goal - value;
  const step = Math.min(rem, Math.abs(gap));
  return { value: value + Math.sign(gap) * step, rem: rem - step };
}

/** A returning shark inside the door: down the door column to the centre slot (SPEC §3.6). */
function homeMove(ctx: Ctx, shark: MutableShark, units: number): void {
  const maze = ctx.maze;
  const slot = tileCentre(maze.denSlots[0]);
  let rem = units;
  if (shark.pos.y !== slot.y) {
    shark.dir = slot.y > shark.pos.y ? "down" : "up";
    const r = approach(shark.pos.y, slot.y, rem);
    shark.pos = { x: shark.pos.x, y: r.value };
    rem = r.rem;
  }
  if (shark.pos.y === slot.y && shark.pos.x !== slot.x) {
    shark.dir = slot.x > shark.pos.x ? "right" : "left";
    const r = approach(shark.pos.x, slot.x, rem);
    shark.pos = { x: r.value, y: shark.pos.y };
  }
  if (shark.pos.x === slot.x && shark.pos.y === slot.y) {
    shark.status = "den";
    shark.dazed = false;
    shark.blind = false;
    shark.reverse = false;
    shark.flick = 0;
    shark.planned = null;
    shark.carry = 0;
    shark.revive = RULES.reviveTicks;
    shark.dir = opposite(towardDoor(maze));
    ctx.events.push({ type: "sharkHome", kind: shark.kind });
  }
}

/** A leaving shark: along its row to the door column, then out through the door (SPEC §3.8). */
function leaveMove(world: World, ctx: Ctx, shark: MutableShark, units: number): void {
  const maze = ctx.maze;
  const doorX = tileCentre(maze.door).x;
  const step = tileCentre(maze.doorstep);
  let rem = units;
  if (shark.pos.x !== doorX) {
    shark.dir = doorX > shark.pos.x ? "right" : "left";
    const r = approach(shark.pos.x, doorX, rem);
    shark.pos = { x: r.value, y: shark.pos.y };
    rem = r.rem;
  }
  if (shark.pos.x === doorX && shark.pos.y !== step.y) {
    shark.dir = step.y > shark.pos.y ? "down" : "up";
    const r = approach(shark.pos.y, step.y, rem);
    shark.pos = { x: shark.pos.x, y: r.value };
  }
  if (shark.pos.x === step.x && shark.pos.y === step.y) {
    shark.status = "active";
    shark.dir = releaseHeading(maze);
    shark.grace = RULES.graceTicks;
    shark.blind = false;
    const next = neighbour(maze, maze.doorstep, shark.dir);
    shark.planned = next === null ? shark.dir : planExit(world, ctx, shark, next, shark.dir);
    ctx.events.push({ type: "sharkReleased", kind: shark.kind });
  }
}

/** Puts a waiting shark on its way out of the den. */
export function startLeaving(shark: MutableShark): void {
  shark.status = "leaving";
  shark.planned = null;
  shark.revive = 0;
  shark.carry = 0;
}

/** Step 4 of a playing tick (SPEC §3.3): every shark moves and steers, in `SHARK_ORDER`. */
export function stepSharks(world: World, ctx: Ctx): void {
  const maze = ctx.maze;
  for (const shark of world.sharks) {
    if (shark.status === "den") continue;
    if (shark.status === "active") {
      shark.blind = inkCovers(maze, world.ink, tileOf(shark.pos));
      if (shark.grace > 0) shark.grace -= 1;
      if (shark.reverse) {
        if (shark.flick > 0) shark.flick -= 1;
        if (shark.flick === 0) reverseNow(world, ctx, shark);
      }
    } else {
      shark.blind = false;
    }
    const speed = advanceCarry(shark.carry, sharkPercent(world, ctx, shark));
    shark.carry = speed.carry;
    if (shark.status === "leaving") leaveMove(world, ctx, shark, speed.move);
    else if (shark.status === "returning" && shark.planned === null) homeMove(ctx, shark, speed.move);
    else steerMove(world, ctx, shark, speed.move);
  }
}

/** The planned exit for a shark placed on a tile centre heading `dir` (used at level and life start). */
export function initialPlan(world: World, ctx: Ctx, shark: MutableShark): Dir {
  const next = neighbour(ctx.maze, tileOf(shark.pos), shark.dir);
  return next === null ? shark.dir : planExit(world, ctx, shark, next, shark.dir);
}
