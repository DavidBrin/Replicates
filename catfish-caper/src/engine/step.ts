/**
 * step — one 1/60 s tick of the rules (SPEC §3.3 has the order, §3.13 the
 * phases). It copies what it changes into a `World` (see `world.ts`), runs the
 * rule modules over it in the SPEC's order, and returns the copy with the
 * events the tick produced. The input state is never touched.
 */
import { stepBonus } from "./bonus";
import { stepCat } from "./cat";
import { stepDen } from "./den";
import { tileOf } from "./grid";
import { centreDistanceSq } from "./movement";
import { stepSharks } from "./sharks";
import { resetActors } from "./state";
import { RULES, extraLifeThreshold, frenzyThresholds, tuningFor } from "./tuning";
import type { GameEvent, GameState, Maze, StepInput, StepResult } from "./types";
import { toWorld, type Ctx, type World } from "./world";

/** Step 2: the ink cloud ages, then a fresh one may be laid (SPEC §3.7). */
function stepInk(world: World, ctx: Ctx, input: StepInput): void {
  if (world.ink !== null) {
    const ticksLeft = world.ink.ticksLeft - 1;
    if (ticksLeft <= 0) {
      world.ink = null;
      ctx.events.push({ type: "inkFaded" });
    } else {
      world.ink = { tile: world.ink.tile, ticksLeft };
    }
  }
  if (input.ink && world.cat.ink > 0) {
    world.cat.ink -= 1;
    const tile = tileOf(world.cat.pos);
    world.ink = { tile, ticksLeft: RULES.inkTicks };
    ctx.events.push({ type: "inkReleased", tile });
  }
}

/** Step 6: eats first, then catches (SPEC §3.3). Returns true if the cat was caught. */
function stepCollisions(world: World, ctx: Ctx): boolean {
  const { maze, events } = ctx;
  const cat = world.cat.pos;
  const eatSq = RULES.eatRadius * RULES.eatRadius;
  const catchSq = RULES.catchRadius * RULES.catchRadius;

  for (const shark of world.sharks) {
    if (shark.status !== "active" || !shark.dazed) continue;
    if (centreDistanceSq(maze, cat, shark.pos) > eatSq) continue;
    shark.status = "returning";
    shark.dazed = false;
    shark.blind = false;
    shark.reverse = false;
    shark.flick = 0;
    shark.grace = 0;
    world.daze.chain += 1;
    const chain = world.daze.chain;
    const points = RULES.chainPoints[Math.min(chain, RULES.chainPoints.length) - 1] as number;
    world.score += points;
    events.push({ type: "sharkEaten", kind: shark.kind, chain, points, at: tileOf(shark.pos) });
    if (chain === RULES.chainPoints.length) {
      world.score += RULES.sweepBonus;
      events.push({ type: "sweep", points: RULES.sweepBonus });
    }
  }

  for (const shark of world.sharks) {
    if (shark.status !== "active" || shark.dazed || shark.grace > 0) continue;
    if (centreDistanceSq(maze, cat, shark.pos) > catchSq) continue;
    world.phase = "caught";
    world.phaseTicks = 0;
    world.caughtBy = shark.kind;
    events.push({ type: "catCaught", by: shark.kind });
    return true;
  }
  return false;
}

/** Step 7: the daze, the waves and the frenzy (SPEC §3.5, §3.6). */
function stepTimers(world: World, ctx: Ctx): void {
  const { tuning, events } = ctx;
  const dazeRunning = world.daze.ticksLeft > 0;

  if (dazeRunning) {
    world.daze.ticksLeft -= 1;
    if (world.daze.ticksLeft === tuning.dazeWarnTicks) events.push({ type: "dazeWarning" });
    if (world.daze.ticksLeft === 0) {
      world.daze.chain = 0;
      for (const shark of world.sharks) shark.dazed = false;
      events.push({ type: "dazeEnded" });
    }
  } else {
    world.wave.ticksLeft -= 1;
    if (world.wave.ticksLeft <= 0) {
      const waves = tuning.waves;
      // Past the end, the last two entries (hunt, patrol) loop forever (D7).
      const index = world.wave.index + 1 < waves.length ? world.wave.index + 1 : waves.length - 2;
      const mode = index % 2 === 0 ? "patrol" : "hunt";
      world.wave = { mode, index, ticksLeft: waves[index] ?? 0 };
      events.push({ type: "waveChanged", mode });
      for (const shark of world.sharks) {
        if (shark.status !== "active") continue;
        shark.reverse = true;
        shark.flick = RULES.flickTicks;
      }
    }
  }

  // Frenzy only runs while the den is on personal counters (SPEC §3.5).
  if (!world.release.useGlobal) {
    const { stage1, stage2 } = frenzyThresholds(world.crumbsTotal, tuning);
    const stage = world.crumbsLeft <= stage2 ? 2 : world.crumbsLeft <= stage1 ? 1 : 0;
    while (world.frenzy < stage) {
      world.frenzy = (world.frenzy + 1) as 1 | 2;
      events.push({ type: "frenzy", stage: world.frenzy });
    }
  }
}

/** Pays every extra life the score has reached, up to the cap (SPEC §3.11). */
function payExtraLives(world: World, events: GameEvent[]): void {
  while (world.score >= extraLifeThreshold(world.extraLivesAwarded)) {
    world.extraLivesAwarded += 1;
    if (world.lives < RULES.maxLives) {
      world.lives += 1;
      events.push({ type: "extraLife", lives: world.lives });
    }
  }
}

function playingTick(state: GameState, maze: Maze, input: StepInput): StepResult {
  const world = toWorld(state);
  const ctx: Ctx = { maze, tuning: tuningFor(state.level), events: [], foodOwned: false, crumbEaten: false };
  world.phaseTicks += 1;
  world.levelTicks += 1;

  stepCat(world, ctx, input); // 1
  stepInk(world, ctx, input); // 2
  stepDen(world, ctx); // 3
  stepSharks(world, ctx); // 4
  stepBonus(world, ctx); // 5
  const caught = stepCollisions(world, ctx); // 6
  if (!caught) {
    stepTimers(world, ctx); // 7
    if (world.crumbsLeft === 0 && world.catnipLeft === 0) {
      // 8
      const bonus = RULES.clearBonusBase + RULES.clearBonusPerLife * world.lives;
      world.score += bonus;
      world.phase = "cleared";
      world.phaseTicks = 0;
      ctx.events.push({ type: "levelCleared", level: world.level, bonus });
    }
  }
  payExtraLives(world, ctx.events);
  return { state: world, events: ctx.events };
}

/** The end of the faint: a new life, or the end of the game (SPEC §3.13). */
function afterFaint(state: GameState, maze: Maze): StepResult {
  const world = toWorld(state);
  world.lives -= 1;
  if (world.lives <= 0) {
    world.lives = 0;
    world.phase = "over";
    world.phaseTicks = 0;
    return { state: world, events: [{ type: "gameOver", score: world.score }] };
  }
  const ctx: Ctx = { maze, tuning: tuningFor(state.level), events: [], foodOwned: false, crumbEaten: false };
  resetActors(world, ctx);
  world.release = { useGlobal: true, globalCount: 0, idleTicks: 0, holdTicks: RULES.holdTicks };
  world.phase = "ready";
  world.phaseTicks = 0;
  return { state: world, events: [{ type: "lifeLost", livesLeft: world.lives }] };
}

export function step(state: GameState, maze: Maze, input: StepInput): StepResult {
  if (state.mazeId !== maze.id) {
    throw new Error(`engine: step was given maze "${maze.id}" for a game on "${state.mazeId}"`);
  }
  const ticks = state.phaseTicks + 1;
  switch (state.phase) {
    case "over":
      return { state, events: [] };
    case "playing":
      return playingTick(state, maze, input);
    case "cleared":
      return { state: { ...state, phaseTicks: ticks }, events: [] };
    case "ready": {
      // A level's ready is the one with no playing ticks behind it yet.
      const levelStart = state.levelTicks === 0;
      const events: GameEvent[] = state.phaseTicks === 0 && levelStart ? [{ type: "levelStarted", level: state.level }] : [];
      if (ticks >= (levelStart ? RULES.readyTicks : RULES.readyAfterDeathTicks)) {
        events.push({ type: "play" });
        return { state: { ...state, phase: "playing", phaseTicks: 0 }, events };
      }
      return { state: { ...state, phaseTicks: ticks }, events };
    }
    case "caught":
      if (ticks >= RULES.caughtTicks) {
        return { state: { ...state, phase: "fainting", phaseTicks: 0 }, events: [{ type: "faint" }] };
      }
      return { state: { ...state, phaseTicks: ticks }, events: [] };
    case "fainting":
      if (ticks >= RULES.faintTicks) return afterFaint(state, maze);
      return { state: { ...state, phaseTicks: ticks }, events: [] };
  }
}
