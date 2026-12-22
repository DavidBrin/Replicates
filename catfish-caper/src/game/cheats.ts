/**
 * State surgery for the e2e suite's `window.__catfishDebug.cheat.*` (SPEC
 * §11). None of this is reachable in a normal build: the debug handle that
 * calls it is only installed when `NEXT_PUBLIC_CATFISH_DEBUG === "1"`.
 *
 * Each function returns a new `GameState` (the engine's no-mutation rule holds
 * out here too) and keeps the derived counters (`crumbsLeft`, `catnipLeft`)
 * consistent with `food`, so the engine never sees a state it could not have
 * produced itself — only one it would not have reached this quickly.
 */
import {
  isCatWater,
  isSharkWater,
  tileCentre,
  tileIndex,
  tileOf,
  type Dir,
  type GameState,
  type LevelTuning,
  type Maze,
  type SharkKind,
  type Tile,
} from "@/engine";

export function setLives(state: GameState, lives: number): GameState {
  return { ...state, lives: Math.max(0, Math.floor(lives)) };
}

/**
 * The score, with the extra lives it would have paid already counted as paid
 * (SPEC §3.11: 10,000, 40,000, then every 40,000), so the next tick does not
 * hand out a surprise life and a test that sets up a last life keeps it last.
 */
export function setScore(state: GameState, score: number): GameState {
  const next = Math.max(0, Math.floor(score));
  const threshold = (n: number) => (n === 0 ? 10_000 : 40_000 * n);
  let awarded = 0;
  while (next >= threshold(awarded)) awarded++;
  return { ...state, score: next, extraLivesAwarded: Math.max(state.extraLivesAwarded, awarded) };
}

/**
 * Eats every catnip and all but `leave` crumbs, keeping the ones nearest the
 * cat (Manhattan distance, then tile order), so a test can clear a level in
 * a few steps instead of a few minutes.
 */
export function clearFood(state: GameState, maze: Maze, leave: number): GameState {
  const cat = tileOf(state.cat.pos);
  const crumbs = maze.crumbTiles
    .filter((i) => state.food[i] === 1)
    .map((i) => ({ i, d: Math.abs((i % maze.width) - cat.x) + Math.abs(Math.floor(i / maze.width) - cat.y) }))
    .sort((a, b) => a.d - b.d || a.i - b.i);
  const keep = new Set(crumbs.slice(0, Math.max(0, Math.floor(leave))).map((c) => c.i));
  const food = state.food.map((v, i) => (keep.has(i) ? v : 0));
  return { ...state, food, crumbsLeft: keep.size, catnipLeft: 0 };
}

function assertTile(ok: boolean, what: string, tile: Tile): void {
  if (!ok) throw new Error(`cheat: ${what} cannot go on tile (${tile.x}, ${tile.y})`);
}

/** The cat, stood still on the centre of `tile`, facing `dir`. */
export function placeCat(state: GameState, maze: Maze, tile: Tile, dir: Dir = state.cat.dir): GameState {
  assertTile(isCatWater(maze, tile), "the cat", tile);
  return {
    ...state,
    cat: { ...state.cat, pos: tileCentre(tile), dir, carry: 0, moving: true, wantDir: null, wantTicks: 0, eatPause: 0 },
  };
}

/** A shark, active and out of its grace, on the centre of `tile` heading `dir`. */
export function placeShark(state: GameState, maze: Maze, kind: SharkKind, tile: Tile, dir: Dir = "left"): GameState {
  assertTile(isSharkWater(maze, tile) && maze.cells[tileIndex(maze, tile)] === "path", `the ${kind}`, tile);
  return {
    ...state,
    sharks: state.sharks.map((s) =>
      s.kind === kind
        ? {
            ...s,
            status: "active" as const,
            pos: tileCentre(tile),
            dir,
            planned: dir,
            carry: 0,
            reverse: false,
            flick: 0,
            grace: 0,
            revive: 0,
            blind: false,
          }
        : s,
    ),
  };
}

/** As if catnip had just been eaten (SPEC §3.6), without moving the cat. */
export function daze(state: GameState, tuning: LevelTuning): GameState {
  return {
    ...state,
    daze: { ticksLeft: tuning.dazeTicks, chain: 0 },
    sharks: state.sharks.map((s) => (s.status === "returning" ? s : { ...s, dazed: true })),
  };
}
