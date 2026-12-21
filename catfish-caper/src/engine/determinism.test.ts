// @vitest-environment node
import { describe, expect, it } from "vitest";

import { autopilot } from "./autopilot";
import { hashState } from "./hash";
import { parseMaze } from "./maze";
import { createGame } from "./state";
import { step } from "./step";
import { runAutopilot } from "./testing/autopilotRun";
import { FIXTURE_MAZE, LATTICE_MAZE } from "./testing/fixtures";
import type { Dir, GameState, Maze, StepInput } from "./types";

const DIRS: (Dir | null)[] = [null, "up", "left", "down", "right"];

/** A scripted input log: a deterministic scramble of directions and the odd ink press. */
function scripted(tick: number): StepInput {
  const k = Math.imul(tick + 1, 2654435761) >>> 0;
  return { dir: DIRS[(k >>> 7) % 5] ?? null, ink: tick % 411 === 200 };
}

function hashes(maze: Maze, seed: number, ticks: number, drive: (s: GameState, t: number) => StepInput): number[] {
  let state = createGame({ seed, maze });
  const out: number[] = [];
  for (let t = 0; t < ticks; t++) {
    // Hold each scripted direction for 20 ticks so the cat actually goes somewhere.
    state = step(state, maze, drive(state, t)).state;
    out.push(hashState(state));
  }
  return out;
}

describe("determinism (SPEC §4.2)", () => {
  const maze = parseMaze(LATTICE_MAZE);
  const drive = (s: GameState, t: number): StepInput => (t % 300 < 200 ? { dir: autopilot(s, maze), ink: false } : scripted(Math.floor(t / 20)));

  it("gives the same hash at every tick for the same seed and inputs", () => {
    expect(hashes(maze, 7, 4000, drive)).toEqual(hashes(maze, 7, 4000, drive));
  });

  it("diverges once the seeded randomness is drawn on a different seed", () => {
    const a = hashes(maze, 7, 4000, drive);
    const b = hashes(maze, 8, 4000, drive);
    expect(a[a.length - 1]).not.toBe(b[b.length - 1]);
  });

  it("hashes every field: changing any one changes the hash", () => {
    const g = createGame({ seed: 1, maze });
    const base = hashState(g);
    const variants: GameState[] = [
      { ...g, rng: g.rng + 1 },
      { ...g, score: 10 },
      { ...g, food: g.food.map((f, i) => (i === g.food.indexOf(1) ? 0 : f)) },
      { ...g, cat: { ...g.cat, carry: 1 } },
      { ...g, cat: { ...g.cat, wantDir: "up" } },
      { ...g, sharks: g.sharks.map((s, i) => (i === 3 ? { ...s, dotCounter: 1 } : s)) },
      { ...g, sharks: g.sharks.map((s, i) => (i === 0 ? { ...s, planned: "down" as const } : s)) },
      { ...g, wave: { ...g.wave, ticksLeft: 1 } },
      { ...g, release: { ...g.release, idleTicks: 1 } },
      { ...g, ink: { tile: { x: 1, y: 1 }, ticksLeft: 1 } },
      { ...g, caughtBy: "shy" },
      { ...g, phase: "playing" },
    ];
    for (const v of variants) expect(hashState(v)).not.toBe(base);
  });
});

describe("the autopilot (SPEC §3.12)", () => {
  it("is a pure function of the state", () => {
    const maze = parseMaze(FIXTURE_MAZE);
    let state: GameState = { ...createGame({ seed: 5, maze }), phase: "playing" };
    for (let t = 0; t < 600; t++) {
      const a = autopilot(state, maze);
      expect(autopilot(state, maze)).toBe(a);
      state = step(state, maze, { dir: a, ink: false }).state;
    }
  });

  it("replays a whole level identically", () => {
    const a = runAutopilot(FIXTURE_MAZE, 11);
    const b = runAutopilot(FIXTURE_MAZE, 11);
    expect(a.finalHash).toBe(b.finalHash);
    expect(a.ticks).toBe(b.ticks);
  });

  it("returns null when there is nothing to play", () => {
    const maze = parseMaze(FIXTURE_MAZE);
    const g = createGame({ seed: 1, maze });
    expect(autopilot(g, maze)).toBeNull(); // still in ready
    expect(autopilot({ ...g, phase: "playing", food: g.food.map(() => 0) }, maze)).toBeNull();
  });
});

describe("the golden replay (SPEC §11)", () => {
  /**
   * One scripted level, pinned: the autopilot clears level 1 of the lattice
   * board from seed 2. A rule change that moves any actor by a single unit
   * changes this hash. If the change is intended, re-run this test, read the
   * new numbers off the failure, and update them here in the same commit.
   */
  it("clears level 1 of the lattice board from seed 2 to the same hash, tick and score", () => {
    const r = runAutopilot(LATTICE_MAZE, 2);
    expect({ cleared: r.cleared, ticks: r.ticks, score: r.final.score, hash: r.finalHash }).toEqual(GOLDEN);
  });
});

const GOLDEN = { cleared: true, ticks: 4657, score: 6590, hash: 1144592399 };
