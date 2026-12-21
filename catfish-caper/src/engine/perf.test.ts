// @vitest-environment node
import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import { autopilot } from "./autopilot";
import { parseMaze } from "./maze";
import { createGame } from "./state";
import { step } from "./step";
import { FIXTURE_MAZE } from "./testing/fixtures";
import type { GameState, StepInput } from "./types";

/**
 * SPEC §10: a tick is budgeted at < 0.05 ms. The inputs are recorded first
 * (from an autopilot run, so the ticks are realistic: eating, dazes, deaths),
 * then `step` alone is timed replaying them. The best of three passes is
 * compared, so a busy machine running other test files in parallel does not
 * flake it; the budget itself is the SPEC's, unpadded.
 */
describe("performance (SPEC §10)", () => {
  it("steps 3,600 ticks at under 0.05 ms a tick on average", () => {
    const maze = parseMaze(FIXTURE_MAZE);
    const start: GameState = { ...createGame({ seed: 4, maze }), phase: "playing" };
    const inputs: StepInput[] = [];
    let s = start;
    for (let t = 0; t < 3600; t++) {
      const input = { dir: autopilot(s, maze), ink: t === 1000 };
      inputs.push(input);
      s = step(s, maze, input).state;
    }

    let best = Infinity;
    for (let pass = 0; pass < 3; pass++) {
      let state = start;
      const t0 = performance.now();
      for (const input of inputs) state = step(state, maze, input).state;
      best = Math.min(best, performance.now() - t0);
      expect(state.levelTicks).toBeGreaterThan(0);
    }
    expect(best / inputs.length).toBeLessThan(0.05);
  });
});
