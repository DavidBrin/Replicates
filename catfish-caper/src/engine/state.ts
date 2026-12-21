/**
 * createGame / advanceLevel — fresh states (SPEC §3.8, §3.13).
 *
 * STUB — slice S1 implements this file. The signature is the contract.
 */
import type { GameState, Maze } from "./types";

export interface NewGameOptions {
  readonly seed: number;
  readonly maze: Maze;
  /** Defaults to 1. */
  readonly level?: number;
  /** Defaults to 3. */
  readonly lives?: number;
}

export function createGame(options: NewGameOptions): GameState {
  void options;
  throw new Error("engine: createGame is not implemented yet");
}

export function advanceLevel(state: GameState, maze: Maze): GameState {
  void state;
  void maze;
  throw new Error("engine: advanceLevel is not implemented yet");
}
