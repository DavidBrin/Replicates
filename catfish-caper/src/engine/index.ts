/**
 * The engine's public API (SPEC §4.1) — the second published contract, wired
 * to the modules that implement it. Slices fill in those modules; nobody
 * edits this file. The engine is pure and deterministic: no wall clock, no
 * `Math.random`, no DOM, and nothing it is given is ever mutated
 * (`layering.test.ts` enforces the first three, `immutability.test.ts` the
 * last). Nothing outside `src/engine` may import an engine file other than
 * this one.
 *
 * - `parseMaze(def)` — an authored maze (SPEC §3.9 legend) to a `Maze`.
 *   Throws, naming row and column, on anything that is not a legal shape.
 * - `validateMaze(maze)` — every SPEC §3.9 rule the maze breaks; [] when fit.
 * - `createGame({ seed, maze, level?, lives? })` — a fresh game in `ready`.
 * - `step(state, maze, input)` — exactly one tick; the one door into the rules.
 * - `advanceLevel(state, maze)` — from `cleared`, the next level on `maze`:
 *   score, lives, extra-life progress and the PRNG carry over.
 * - `tuningFor(level)` — the difficulty table (SPEC §3.11), total for level ≥ 1.
 * - `hud(state)` — the HUD summary.
 * - `hashState(state)` — FNV-1a over every field in a fixed order.
 * - `autopilot(state, maze)` — the attract-mode / winnability policy (§3.12).
 */
export * from "./types";

export { parseMaze, tileIndex, neighbour, isCatWater, isSharkWater, MAZE_WIDTH, MAZE_HEIGHT } from "./maze";
export { tileOf, tileCentre, opposite, DELTA, DIRS } from "./grid";
export { validateMaze } from "./validate";
export { createGame, advanceLevel, type NewGameOptions } from "./state";
export { step } from "./step";
export { tuningFor } from "./tuning";
export { hud } from "./hud";
export { hashState } from "./hash";
export { autopilot } from "./autopilot";
