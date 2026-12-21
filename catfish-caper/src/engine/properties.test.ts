// @vitest-environment node
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { autopilot } from "./autopilot";
import { isHorizontal, opposite, tileCentre, tileOf } from "./grid";
import { hashState } from "./hash";
import { isCatWater, isSharkWater, parseMaze } from "./maze";
import { createGame } from "./state";
import { step } from "./step";
import { boardFixture, TEST_MAZES } from "./testing/fixtures";
import { parkSharks, playing, runUntil, shark, withCat, withShark } from "./testing/scenario";
import { HALF_TILE, UNITS_PER_TILE, type Dir, type GameEvent, type GameState, type Maze, type StepInput } from "./types";

/**
 * SPEC §11's engine properties, over random input logs on every full-size
 * test board. A log is a list of (direction or "auto", ink, hold) entries;
 * "auto" lets the autopilot steer for that stretch, so runs reach dazes,
 * eaten sharks, deaths and frenzies, not just random wandering.
 */

type Want = Dir | null | "auto";
interface Entry {
  readonly want: Want;
  readonly ink: boolean;
  readonly hold: number;
}

const entry = fc.record({
  want: fc.constantFrom<Want>(null, "up", "down", "left", "right", "auto", "auto", "auto"),
  ink: fc.boolean(),
  hold: fc.integer({ min: 1, max: 45 }),
});

const BOARDS = TEST_MAZES.map((def) => ({ def, maze: parseMaze(def) }));

function inWater(maze: Maze, state: GameState): string[] {
  const bad: string[] = [];
  const inBoard = (x: number, y: number) => x >= 0 && y >= 0 && x < maze.width * UNITS_PER_TILE && y < maze.height * UNITS_PER_TILE;
  const cat = state.cat.pos;
  if (!inBoard(cat.x, cat.y) || !isCatWater(maze, tileOf(cat))) bad.push(`cat at ${JSON.stringify(cat)}`);
  for (const s of state.sharks) {
    const open = s.status === "active" ? isCatWater(maze, tileOf(s.pos)) : isSharkWater(maze, tileOf(s.pos));
    if (!inBoard(s.pos.x, s.pos.y) || !open) bad.push(`${s.kind} (${s.status}) at ${JSON.stringify(s.pos)}`);
  }
  if (state.bonus !== null && !isCatWater(maze, tileOf(state.bonus.pos))) bad.push("bonus in a wall");
  return bad;
}

/**
 * Plays a log from a fresh game on `maze`. After every tick `check(prev, next,
 * events)` returns its broken invariants (plain checks, not `expect`, which is
 * far too slow to call thousands of times a run); the first one fails the run.
 */
function play(
  maze: Maze,
  seed: number,
  level: number,
  log: readonly Entry[],
  check: (prev: GameState, next: GameState, events: readonly GameEvent[]) => string[],
): void {
  let state: GameState = { ...createGame({ seed, maze, level }), phase: "playing" };
  let tick = 0;
  for (const e of log) {
    for (let i = 0; i < e.hold; i++) {
      if (state.phase === "cleared") return;
      const dir = e.want === "auto" ? autopilot(state, maze) : e.want;
      const input: StepInput = { dir, ink: e.ink && i === 0 };
      const before = hashState(state);
      const r = step(state, maze, input);
      const broken = check(state, r.state, r.events);
      if (hashState(state) !== before) broken.push("step mutated its input");
      expect(broken, `tick ${tick}`).toEqual([]);
      state = r.state;
      tick += 1;
    }
  }
}

describe("engine properties (SPEC §11)", () => {
  for (const { def, maze } of BOARDS) {
    describe(`on ${def.id}`, () => {
      const arbitrary = [fc.integer({ min: 0, max: 0x7fffffff }), fc.integer({ min: 1, max: 14 }), fc.array(entry, { minLength: 10, maxLength: 50 })] as const;

      it("never puts an actor's centre inside a wall, food only falls, score only rises", () => {
        fc.assert(
          fc.property(...arbitrary, (seed, level, log) => {
            play(maze, seed, level, log, (prev, next) => {
              const broken = inWater(maze, next);
              if (next.level === prev.level) {
                for (let i = 0; i < next.food.length; i++) {
                  if (next.food[i] === 1 && prev.food[i] !== 1) broken.push(`food reappeared on tile ${i}`);
                }
              }
              if (next.score < prev.score) broken.push(`score fell from ${prev.score} to ${next.score}`);
              return broken;
            });
          }),
          { numRuns: 60 },
        );
      });

      it("keeps active sharks on a lane's centreline, so they never turn mid-tile, and reverses them only when forced", () => {
        fc.assert(
          fc.property(...arbitrary, (seed, level, log) => {
            play(maze, seed, level, log, (prev, next, events) => {
              const broken: string[] = [];
              // A lost life teleports everyone home; only a tick of play is a move.
              if (prev.phase !== "playing") return broken;
              const catnip = events.some((e) => e.type === "catnipEaten");
              next.sharks.forEach((s, i) => {
                if (s.status !== "active") return;
                const across = isHorizontal(s.dir) ? s.pos.y : s.pos.x;
                if (across % UNITS_PER_TILE !== HALF_TILE) broken.push(`${s.kind} off its lane at ${JSON.stringify(s.pos)}`);
                const before = prev.sharks[i]!;
                if (before.status === "active" && s.dir === opposite(before.dir)) {
                  const forced = catnip || (before.reverse && !s.reverse);
                  if (!forced) broken.push(`${s.kind} reversed unforced`);
                }
              });
              return broken;
            });
          }),
          { numRuns: 60 },
        );
      });
    });
  }

  it("detects a head-on meeting at any phase offset, speed and direction", () => {
    const def = boardFixture(["##########################", "#                        #", "# ###################### #", "#C                       #", "##########################"]);
    const base = playing(def);
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 0, max: 479 }),
        fc.integer({ min: 0, max: 479 }),
        fc.boolean(),
        fc.constantFrom(0, 1, 2),
        (level, catPhase, sharkPhase, catGoesRight, frenzy) => {
          const s = playing(def, { level });
          const y = tileCentre({ x: 3, y: 1 }).y;
          const left = tileCentre({ x: 3, y: 1 }).x + catPhase;
          const right = tileCentre({ x: 20, y: 1 }).x - sharkPhase;
          const [catX, sharkX] = catGoesRight ? [left, right] : [right, left];
          const catDir: Dir = catGoesRight ? "right" : "left";
          const state = withShark(
            withCat({ ...parkSharks(s.state, ["hunter"]), frenzy }, { pos: { x: catX, y }, dir: catDir }),
            "hunter",
            { pos: { x: sharkX, y }, dir: opposite(catDir), planned: opposite(catDir) },
          );
          const passed = (st: GameState) => {
            const c = st.cat.pos.x;
            const k = shark(st, "hunter").pos.x;
            return catGoesRight ? c >= k : c <= k;
          };
          const r = runUntil({ maze: base.maze, state }, (st) => st.phase !== "playing" || passed(st), 600);
          expect(r.state.phase).toBe("caught");
        },
      ),
      { numRuns: 300 },
    );
  });
});
