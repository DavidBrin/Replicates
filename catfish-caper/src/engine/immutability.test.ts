// @vitest-environment node
import { describe, expect, it } from "vitest";

import { autopilot } from "./autopilot";
import { hud } from "./hud";
import { parseMaze } from "./maze";
import { advanceLevel, createGame } from "./state";
import { step } from "./step";
import { TEST_MAZES } from "./testing/fixtures";
import type { GameState, Maze } from "./types";

/**
 * `step` never mutates its input (SPEC §4.2 rule 4). Every state, the maze and
 * every input are deep-frozen before they are handed over; in a strict-mode
 * module, writing to a frozen object throws, so a stray mutation anywhere in
 * the rules fails here with a stack trace pointing at it.
 */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

describe("immutability (SPEC §4.2 rule 4)", () => {
  for (const def of TEST_MAZES) {
    it(`plays frozen states through every phase on ${def.id} without a write`, () => {
      const maze: Maze = deepFreeze(parseMaze(def));
      let state: GameState = deepFreeze(createGame({ seed: 3, maze, lives: 2 }));
      const phases = new Set<string>();
      for (let tick = 0; tick < 12_000 && state.phase !== "over"; tick++) {
        // The autopilot plays, with a burst of ink now and then and a wander every so often,
        // so dazes, eaten sharks, deaths and level clears all happen.
        const wander = tick % 900 > 820;
        const input = deepFreeze({ dir: wander ? "up" : autopilot(state, maze), ink: tick % 700 === 0 } as const);
        const snapshot = JSON.stringify(state);
        const r = step(state, maze, input);
        expect(JSON.stringify(state)).toBe(snapshot);
        hud(state);
        state = deepFreeze(r.state);
        phases.add(state.phase);
        if (state.phase === "cleared") state = deepFreeze(advanceLevel(state, maze));
      }
      expect([...phases].sort()).toEqual(expect.arrayContaining(["caught", "fainting", "playing", "ready"]));
    });
  }
});
