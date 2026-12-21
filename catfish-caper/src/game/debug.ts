/**
 * `window.__catfishDebug` (SPEC §11): the handle the Playwright suite drives.
 *
 * Installed only when the build inlined `NEXT_PUBLIC_CATFISH_DEBUG === "1"`
 * (`debugFlag.ts`, Risk's strict form). It uses accessors, not per-frame
 * snapshots (super-smash's idiom): publishing a fresh object sixty times a
 * second would put garbage on the hot loop to serve a test that reads it
 * twice. Everything returned is a structured clone, so a spec can never
 * reach back into the live state.
 *
 * `pause()` / `step(n)` / `resume()` stop the clock feeding ticks and crank
 * them by hand, so a spec can hold a key for exactly N ticks however loaded
 * the machine is. That pause is the harness's, not the game's: the in-game
 * pause menu is a scene, and `scene()` reports it.
 */
import type { Dir, GameState, Maze, SharkKind, Tile } from "@/engine";
import type { Settings } from "@/ports/settings";

import { catfishDebugEnabled } from "./debugFlag";
import { runnerCheats, type Runner } from "./runner";
import type { SceneState } from "./scenes";

export interface CatfishDebug {
  /** The scene machine's state (`.screen.kind` is the screen: "title", "play"…). */
  scene(): SceneState;
  /** The live game's engine state, or null when no game exists. */
  state(): GameState | null;
  maze(): Maze | null;
  settings(): Settings;
  /** Ticks run since load. */
  ticks(): number;
  /** Stop the clock feeding ticks (the game itself is not paused). */
  pause(): void;
  /** Run `n` ticks now (default 1), draining real input each tick, then paint. */
  step(n?: number): void;
  resume(): void;
  paused(): boolean;
  /** Let the attract-mode autopilot play the live game. */
  setAutopilot(on: boolean): void;
  /** A tap at a logical screen point, as the canvas would deliver it. */
  tap(x: number, y: number): void;
  readonly cheat: {
    setLives(n: number): void;
    setScore(n: number): void;
    /** Eat every catnip and all but `leave` crumbs (the ones nearest the cat stay). */
    clearFood(leave?: number): void;
    placeCat(tile: Tile, dir?: Dir): void;
    placeShark(kind: SharkKind, tile: Tile, dir?: Dir): void;
    /** As if catnip had just been eaten. */
    daze(): void;
  };
}

declare global {
  interface Window {
    __catfishDebug?: CatfishDebug;
  }
}

function clone<T>(value: T): T {
  return typeof structuredClone === "function" ? structuredClone(value) : (JSON.parse(JSON.stringify(value)) as T);
}

export function createDebugHandle(runner: Runner): CatfishDebug {
  return {
    scene: () => clone(runner.scene),
    state: () => (runner.game ? clone(runner.game) : null),
    maze: () => (runner.maze ? clone(runner.maze) : null),
    settings: () => clone(runner.settings),
    ticks: () => runner.ticks,
    pause: () => runner.freeze(true),
    step: (n = 1) => runner.advance(Math.max(0, Math.floor(n))),
    resume: () => runner.freeze(false),
    paused: () => runner.frozen,
    setAutopilot: (on) => runner.setAutopilot(on),
    tap: (x, y) => runner.tap(x, y),
    cheat: runnerCheats(runner),
  };
}

/**
 * Installs the handle when the flag is on; returns the uninstall. A no-op
 * (returning a no-op) when the flag is off or there is no window, so the
 * caller never guards.
 */
export function installDebug(runner: Runner, enabled: boolean = catfishDebugEnabled()): () => void {
  if (!enabled || typeof window === "undefined") return () => {};
  const handle = createDebugHandle(runner);
  window.__catfishDebug = handle;
  return () => {
    if (window.__catfishDebug === handle) delete window.__catfishDebug;
  };
}
