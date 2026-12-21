/**
 * hashState — 32-bit FNV-1a over every field, in a fixed order (SPEC §4.2).
 *
 * STUB — slice S1 implements this file. The signature is the contract.
 */
import type { GameState } from "./types";

export function hashState(state: GameState): number {
  void state;
  throw new Error("engine: hashState is not implemented yet");
}
