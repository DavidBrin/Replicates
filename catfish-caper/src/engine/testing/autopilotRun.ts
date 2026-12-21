/**
 * Drives a whole level with the autopilot (SPEC §3.12, §11 "Winnability").
 * Shared by the engine's own winnability test and, later, the content
 * slice's tests over the shipped mazes: `@/engine/testing/autopilotRun`.
 */
import { autopilot } from "../autopilot";
import { hashState } from "../hash";
import { parseMaze } from "../maze";
import { createGame } from "../state";
import { step } from "../step";
import type { GameEvent, GameState, MazeDef } from "../types";

export interface AutopilotRun {
  /** True when the level reached `cleared`. */
  readonly cleared: boolean;
  /** Ticks stepped, every phase included. */
  readonly ticks: number;
  readonly livesLost: number;
  readonly sharksEaten: number;
  readonly final: GameState;
  readonly finalHash: number;
}

/** Plays `level` (default 1) of `def` from `seed` with the autopilot until it clears, ends, or `maxTicks` pass. */
export function runAutopilot(def: MazeDef, seed: number, maxTicks = 60 * 60 * 5, level = 1): AutopilotRun {
  const maze = parseMaze(def);
  let state = createGame({ seed, maze, level });
  let ticks = 0;
  let livesLost = 0;
  let sharksEaten = 0;
  const count = (events: readonly GameEvent[]): void => {
    for (const e of events) {
      if (e.type === "lifeLost" || e.type === "gameOver") livesLost += 1;
      if (e.type === "sharkEaten") sharksEaten += 1;
    }
  };
  while (ticks < maxTicks && state.phase !== "cleared" && state.phase !== "over") {
    const result = step(state, maze, { dir: autopilot(state, maze), ink: false });
    count(result.events);
    state = result.state;
    ticks += 1;
  }
  return { cleared: state.phase === "cleared", ticks, livesLost, sharksEaten, final: state, finalHash: hashState(state) };
}
