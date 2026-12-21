/**
 * The bubble treasure (SPEC §3.7): it appears twice a level as crumbs go,
 * drifts at random over cat water, pops after 10 s, and pays out when the cat
 * swims into it.
 */
import { DIRS, opposite, tileCentre, tileOf } from "./grid";
import { isCatWater, neighbour } from "./maze";
import { advanceCarry, centreDistanceSq, distanceToNextCentre, moveAlong, withCurrent } from "./movement";
import { pick } from "./prng";
import { RULES } from "./tuning";
import type { Dir, Tile } from "./types";
import type { Ctx, MutableBonus, World } from "./world";

/** A random cat-water exit from `tile` that does not reverse `dir` (reversing only when walled in). */
function driftExit(world: World, ctx: Ctx, tile: Tile, dir: Dir | null): Dir | null {
  const maze = ctx.maze;
  const open = DIRS.filter((d) => {
    const next = neighbour(maze, tile, d);
    return next !== null && isCatWater(maze, next);
  });
  const forward = dir === null ? open : open.filter((d) => d !== opposite(dir));
  const choices = forward.length > 0 ? forward : open;
  if (choices.length === 0) return null;
  if (choices.length === 1) return choices[0] as Dir;
  const r = pick(world.rng, choices);
  world.rng = r.seed;
  return r.value as Dir;
}

function driftMove(world: World, ctx: Ctx, bonus: MutableBonus): void {
  const maze = ctx.maze;
  const speed = advanceCarry(bonus.carry, withCurrent(maze, tileOf(bonus.pos), bonus.dir, RULES.bonusSpeed));
  bonus.carry = speed.carry;
  let rem = speed.move;
  for (let guard = 0; guard < 3 && rem > 0; guard++) {
    const dist = distanceToNextCentre(bonus.pos, bonus.dir);
    if (dist > rem) {
      bonus.pos = moveAlong(maze, bonus.pos, bonus.dir, rem);
      return;
    }
    bonus.pos = moveAlong(maze, bonus.pos, bonus.dir, dist);
    rem -= dist;
    const exit = driftExit(world, ctx, tileOf(bonus.pos), bonus.dir);
    if (exit === null) return;
    bonus.dir = exit;
  }
}

/** Step 5 of a playing tick (SPEC §3.3). */
export function stepBonus(world: World, ctx: Ctx): void {
  const { maze, tuning, events } = ctx;
  const bonus = world.bonus;
  if (bonus !== null) {
    driftMove(world, ctx, bonus);
    bonus.ticksLeft -= 1;
    if (centreDistanceSq(maze, world.cat.pos, bonus.pos) <= RULES.bonusRadius * RULES.bonusRadius) {
      world.score += bonus.points;
      events.push({ type: "bonusEaten", kind: bonus.kind, points: bonus.points, at: tileOf(bonus.pos) });
      world.bonus = null;
    } else if (bonus.ticksLeft <= 0) {
      events.push({ type: "bonusPopped" });
      world.bonus = null;
    }
  }

  // Appear at 30% and 70% of the level's crumbs eaten, one treasure at a time.
  const due = RULES.bonusAtPercent[world.bonusesSpawned];
  if (world.bonus !== null || due === undefined) return;
  const eaten = world.crumbsTotal - world.crumbsLeft;
  // At least one crumb must have gone, so a board with almost no crumbs does not open with a treasure.
  if (eaten < Math.max(1, Math.floor((world.crumbsTotal * due) / 100))) return;
  const spawn = maze.bonusSpawn;
  const left = neighbour(maze, spawn, "left");
  const dir = left !== null && isCatWater(maze, left) ? "left" : (driftExit(world, ctx, spawn, null) ?? "left");
  world.bonus = {
    kind: tuning.bonusKind,
    points: tuning.bonusPoints,
    ticksLeft: RULES.bonusTicks,
    pos: tileCentre(spawn),
    dir,
    carry: 0,
  };
  world.bonusesSpawned += 1;
  events.push({ type: "bonusAppeared", kind: tuning.bonusKind });
}
