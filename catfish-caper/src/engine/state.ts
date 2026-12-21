/**
 * createGame / advanceLevel — fresh states (SPEC §3.8, §3.13) — and the
 * position reset a lost life shares with them.
 */
import { opposite, tileCentre } from "./grid";
import { normaliseSeed } from "./prng";
import { initialPlan, releaseHeading, towardDoor } from "./sharks";
import { RULES, tuningFor } from "./tuning";
import { SHARK_ORDER, type CatState, type GameState, type Maze, type SharkKind, type SharkState } from "./types";
import { toWorld, type Ctx, type World } from "./world";

export interface NewGameOptions {
  readonly seed: number;
  readonly maze: Maze;
  /** Defaults to 1. */
  readonly level?: number;
  /** Defaults to 3. */
  readonly lives?: number;
}

function startingCat(maze: Maze): CatState {
  return {
    pos: tileCentre(maze.catStart),
    dir: "left",
    carry: 0,
    moving: true,
    wantDir: null,
    wantTicks: 0,
    eatPause: 0,
    ink: 1,
  };
}

function startingShark(maze: Maze, kind: SharkKind): SharkState {
  const hunter = kind === "hunter";
  const slot = maze.denSlots[SHARK_ORDER.indexOf(kind) - 1] ?? maze.denSlots[0];
  return {
    kind,
    status: hunter ? "active" : "den",
    pos: tileCentre(hunter ? maze.hunterStart : slot),
    dir: hunter ? releaseHeading(maze) : opposite(towardDoor(maze)),
    carry: 0,
    dazed: false,
    planned: null,
    reverse: false,
    flick: 0,
    grace: 0,
    dotCounter: 0,
    revive: 0,
    blind: false,
  };
}

/**
 * Puts every actor back on its start (SPEC §3.8) and clears what a life or a
 * level does not carry: the daze, the waves, the frenzy, the ink and the
 * treasure. The Hunter's first exit is planned here, as if it had just
 * reached its start tile's centre.
 */
export function resetActors(world: World, ctx: Ctx): void {
  const { maze, tuning } = ctx;
  world.cat = { ...startingCat(maze) };
  world.sharks = SHARK_ORDER.map((kind) => ({ ...startingShark(maze, kind) }));
  world.wave = { mode: "patrol", index: 0, ticksLeft: tuning.waves[0] ?? 0 };
  world.daze = { ticksLeft: 0, chain: 0 };
  world.frenzy = 0;
  world.ink = null;
  world.bonus = null;
  world.caughtBy = null;
  for (const shark of world.sharks) {
    if (shark.status === "active") shark.planned = initialPlan(world, ctx, shark);
  }
}

interface LevelCarry {
  readonly seed: number;
  readonly rng: number;
  readonly level: number;
  readonly score: number;
  readonly lives: number;
  readonly extraLivesAwarded: number;
}

function levelStart(maze: Maze, carry: LevelCarry): GameState {
  const level = Math.max(1, Math.floor(carry.level));
  const tuning = tuningFor(level);
  const food = new Array<number>(maze.width * maze.height).fill(0);
  for (const i of maze.crumbTiles) food[i] = 1;
  for (const i of maze.catnipTiles) food[i] = 1;
  const shell: GameState = {
    version: 1,
    seed: carry.seed,
    rng: carry.rng,
    level,
    mazeId: maze.id,
    phase: "ready",
    phaseTicks: 0,
    levelTicks: 0,
    score: carry.score,
    lives: carry.lives,
    extraLivesAwarded: carry.extraLivesAwarded,
    food,
    crumbsLeft: maze.crumbTiles.length,
    catnipLeft: maze.catnipTiles.length,
    crumbsTotal: maze.crumbTiles.length,
    cat: startingCat(maze),
    sharks: SHARK_ORDER.map((kind) => startingShark(maze, kind)),
    wave: { mode: "patrol", index: 0, ticksLeft: tuning.waves[0] ?? 0 },
    daze: { ticksLeft: 0, chain: 0 },
    frenzy: 0,
    release: { useGlobal: false, globalCount: 0, idleTicks: 0, holdTicks: 0 },
    ink: null,
    bonus: null,
    bonusesSpawned: 0,
    caughtBy: null,
  };
  const world = toWorld(shell);
  resetActors(world, { maze, tuning, events: [], foodOwned: true, crumbEaten: false });
  return world;
}

/** A fresh game in `ready` on level `level` (default 1) of `maze`. */
export function createGame(options: NewGameOptions): GameState {
  const seed = normaliseSeed(options.seed);
  return levelStart(options.maze, {
    seed,
    rng: seed,
    level: options.level ?? 1,
    score: 0,
    lives: options.lives ?? RULES.startLives,
    extraLivesAwarded: 0,
  });
}

/**
 * The next level on `maze`, in `ready` (SPEC §3.13). Score, lives, extra-life
 * progress and the PRNG carry over. The runner calls it from `cleared`; it is
 * total, so a debug "skip level" may call it from any phase but `over`.
 */
export function advanceLevel(state: GameState, maze: Maze): GameState {
  if (state.phase === "over") throw new Error("engine: advanceLevel called after game over");
  return levelStart(maze, {
    seed: state.seed,
    rng: state.rng,
    level: state.level + 1,
    score: state.score,
    lives: state.lives,
    extraLivesAwarded: state.extraLivesAwarded,
  });
}
