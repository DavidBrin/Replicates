/**
 * Tidbit's tick (SPEC §3.2): the turn buffer, the eat pause, reversing,
 * cornering, moving with the diagonal correction, and eating.
 */
import { isHorizontal, isPerpendicular, opposite, tileCentre, tileOf } from "./grid";
import { isCatWater, neighbour, tileIndex } from "./maze";
import { advanceCarry, along, distanceToNextCentre, moveAlong, offsetPastCentre, withCurrent } from "./movement";
import { startDaze } from "./sharks";
import { RULES } from "./tuning";
import type { Dir, Maze, Point, StepInput, Tile } from "./types";
import { clearFood, type Ctx, type World } from "./world";

/** True when the tile after `tile` in `dir` is not water the cat may enter. */
function blockedAhead(maze: Maze, tile: Tile, dir: Dir): boolean {
  const next = neighbour(maze, tile, dir);
  return next === null || !isCatWater(maze, next);
}

/**
 * Moves the cat `units` along `dir`, stopping on the centre of a tile whose
 * next tile is not cat water. Returns the new position and whether it is
 * stopped against a wall.
 */
function moveCat(maze: Maze, pos: Point, dir: Dir, units: number): { pos: Point; stopped: boolean } {
  const tile = tileOf(pos);
  const offset = offsetPastCentre(pos, dir);
  if (offset === 0 && blockedAhead(maze, tile, dir)) return { pos, stopped: true };
  const dist = distanceToNextCentre(pos, dir);
  if (units >= dist) {
    // Reaching (or passing) the next centre ahead: stop there if the way on is walled.
    const centreTile = offset < 0 ? tile : neighbour(maze, tile, dir);
    if (centreTile === null || blockedAhead(maze, centreTile, dir)) {
      return { pos: moveAlong(maze, pos, dir, dist), stopped: true };
    }
  }
  return { pos: moveAlong(maze, pos, dir, units), stopped: false };
}

/** Pulls the cat's off-axis coordinate toward its lane's centreline by up to `units` (the diagonal cut). */
function correctToLane(pos: Point, dir: Dir, units: number): Point {
  const centre = tileCentre(tileOf(pos));
  if (isHorizontal(dir)) {
    const gap = centre.y - pos.y;
    return { x: pos.x, y: pos.y + Math.sign(gap) * Math.min(units, Math.abs(gap)) };
  }
  const gap = centre.x - pos.x;
  return { x: pos.x + Math.sign(gap) * Math.min(units, Math.abs(gap)), y: pos.y };
}

/** Step 1 of a playing tick. */
export function stepCat(world: World, ctx: Ctx, input: StepInput): void {
  const { maze, tuning } = ctx;
  const cat = world.cat;

  // 1. Buffer.
  if (input.dir !== null) {
    cat.wantDir = input.dir;
    cat.wantTicks = RULES.wantTicks;
  } else if (cat.wantTicks > 0) {
    cat.wantTicks -= 1;
    if (cat.wantTicks === 0) cat.wantDir = null;
  }

  // 2. Eat pause.
  if (cat.eatPause > 0) {
    cat.eatPause -= 1;
    return;
  }

  // 3. Reverse.
  if (cat.wantDir !== null && cat.wantDir === opposite(cat.dir)) {
    cat.dir = cat.wantDir;
    cat.wantDir = null;
  }

  // 4. Turn (cornering).
  if (cat.wantDir !== null && isPerpendicular(cat.wantDir, cat.dir)) {
    const tile = tileOf(cat.pos);
    const centre = tileCentre(tile);
    const offAxis = Math.abs(along(cat.pos, cat.dir) - along(centre, cat.dir));
    if (offAxis <= RULES.cornerWindow && !blockedAhead(maze, tile, cat.wantDir)) {
      cat.dir = cat.wantDir;
      cat.wantDir = null;
    }
  }

  // 5. Move.
  const tile = tileOf(cat.pos);
  const base = world.daze.ticksLeft > 0 ? tuning.catDazeSpeed : tuning.catSpeed;
  const speed = advanceCarry(cat.carry, withCurrent(maze, tile, cat.dir, base));
  cat.carry = speed.carry;
  const moved = moveCat(maze, cat.pos, cat.dir, speed.move);
  cat.pos = correctToLane(moved.pos, cat.dir, speed.move);
  cat.moving = !moved.stopped;

  // 6. Eat.
  const here = tileOf(cat.pos);
  const index = tileIndex(maze, here);
  if (world.food[index] !== 1) return;
  clearFood(world, ctx, index);
  if (maze.catnipTiles.includes(index)) {
    world.catnipLeft -= 1;
    world.score += RULES.catnipPoints;
    cat.eatPause = RULES.catnipPause;
    cat.ink = 1;
    ctx.events.push({ type: "catnipEaten", tile: here });
    startDaze(world, ctx);
  } else {
    world.crumbsLeft -= 1;
    world.score += RULES.crumbPoints;
    cat.eatPause = RULES.crumbPause;
    ctx.crumbEaten = true;
    ctx.events.push({ type: "crumbEaten", tile: here, eatenThisLevel: world.crumbsTotal - world.crumbsLeft });
  }
}
