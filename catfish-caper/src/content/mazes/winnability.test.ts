// @vitest-environment node
import { describe, expect, it } from "vitest";

import { autopilot, createGame, isCatWater, parseMaze, step, tileOf, type GameState, type Maze, type StepInput } from "@/engine";
import { runAutopilot } from "@/engine/testing/autopilotRun";

import { MAZES } from ".";

/**
 * SPEC §11 on the shipped boards. The engine's own winnability and property
 * tests run on fixture mazes because the engine may not import content; this
 * file points the same harness at the four mazes players actually swim.
 */
const SEEDS = [1, 2, 3, 4, 5];

describe.each(MAZES.map((m) => [m.id, m] as const))("%s (shipped maze)", (_id, def) => {
  const maze = parseMaze(def);

  it("the autopilot clears level 1 on at least 3 of 5 seeds", () => {
    const runs = SEEDS.map((seed) => runAutopilot(def, seed));
    const cleared = runs.filter((r) => r.cleared).length;
    const summary = runs.map((r, i) => `seed ${SEEDS[i]}: ${r.cleared ? "cleared" : "lost"} in ${r.ticks}`).join("; ");
    expect(cleared, summary).toBeGreaterThanOrEqual(3);
  });

  it("keeps every actor in water, food falling and score rising over a scrambled game", () => {
    // A cheap stand-in for the engine's fast-check properties: the autopilot,
    // interrupted by a fixed scramble of held directions, plays 3 levels' worth.
    const dirs = ["up", "left", "down", "right", null] as const;
    let state: GameState = createGame({ seed: 7, maze, level: 1 });
    const bad: string[] = [];
    for (let t = 0; t < 60 * 90 && state.phase !== "over" && state.phase !== "cleared"; t++) {
      const scramble = Math.floor(t / 37) % 3 === 0;
      const input: StepInput = { dir: scramble ? dirs[Math.floor(t / 37) % dirs.length]! : autopilot(state, maze), ink: t % 600 === 300 };
      const next = step(state, maze, input).state;
      check(maze, state, next, bad);
      if (bad.length > 0) break;
      state = next;
    }
    expect(bad).toEqual([]);
  });
});

function check(maze: Maze, prev: GameState, next: GameState, bad: string[]): void {
  if (!isCatWater(maze, tileOf(next.cat.pos))) bad.push(`cat in a wall at ${JSON.stringify(next.cat.pos)}`);
  for (const s of next.sharks) {
    if (s.status === "active" && !isCatWater(maze, tileOf(s.pos))) bad.push(`${s.kind} in a wall at ${JSON.stringify(s.pos)}`);
  }
  if (next.score < prev.score) bad.push(`score fell ${prev.score} → ${next.score}`);
  if (prev.phase === next.phase || next.phase === "playing") {
    for (let i = 0; i < next.food.length; i++) {
      if (next.food[i] && !prev.food[i]) bad.push(`food reappeared at ${i}`);
    }
  }
}
