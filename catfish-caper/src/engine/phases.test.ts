// @vitest-environment node
import { describe, expect, it } from "vitest";

import { tileCentre } from "./grid";
import { hud } from "./hud";
import { parseMaze } from "./maze";
import { advanceLevel, createGame } from "./state";
import { step } from "./step";
import { FIXTURE_MAZE, LATTICE_MAZE } from "./testing/fixtures";
import { eventsOf, noFood, playing, run, shark, withCat, withShark, type Scenario } from "./testing/scenario";
import { tuningFor } from "./tuning";
import { NO_INPUT, type GameState } from "./types";

const maze = parseMaze(FIXTURE_MAZE);

/** A playing state where Gnash sits on the cat: caught on the next tick. */
function doomed(lives = 3): Scenario {
  const s = playing(FIXTURE_MAZE, { lives });
  const state = withShark(noFood(s.state), "hunter", { pos: s.state.cat.pos });
  return { ...s, state };
}

describe("createGame", () => {
  it("starts in ready on level 1 with 3 lives, a full board and the seed as the PRNG word", () => {
    const g = createGame({ seed: 42, maze });
    expect(g).toMatchObject({ version: 1, seed: 42, rng: 42, level: 1, lives: 3, score: 0, phase: "ready", mazeId: "fixture" });
    expect(g.crumbsLeft).toBe(257);
    expect(g.crumbsTotal).toBe(257);
    expect(g.catnipLeft).toBe(4);
    expect(g.food.filter((f) => f === 1)).toHaveLength(261);
    expect(g.cat).toMatchObject({ pos: tileCentre(maze.catStart), dir: "left", moving: true, ink: 1 });
    expect(g.wave).toEqual({ mode: "patrol", index: 0, ticksLeft: tuningFor(1).waves[0] });
    expect(g.release).toEqual({ useGlobal: false, globalCount: 0, idleTicks: 0, holdTicks: 0 });
  });

  it("takes a level and a lives count", () => {
    const g = createGame({ seed: 1, maze, level: 7, lives: 5 });
    expect(g.level).toBe(7);
    expect(g.lives).toBe(5);
  });
});

describe("phases (SPEC §3.13)", () => {
  it("holds ready for 150 ticks at a level's start, announcing the level first and play last", () => {
    let s = createGame({ seed: 1, maze });
    const first = step(s, maze, NO_INPUT);
    expect(first.events).toEqual([{ type: "levelStarted", level: 1 }]);
    s = first.state;
    for (let i = 2; i < 150; i++) {
      const r = step(s, maze, { dir: "up", ink: true });
      expect(r.events).toEqual([]);
      expect(r.state.cat).toEqual(s.cat);
      s = r.state;
    }
    const last = step(s, maze, NO_INPUT);
    expect(last.events).toEqual([{ type: "play" }]);
    expect(last.state.phase).toBe("playing");
    expect(last.state.phaseTicks).toBe(0);
  });

  it("freezes 45 ticks when caught, faints for 90, then respawns on the global counter", () => {
    const s = doomed();
    const caught = run(s, 1);
    expect(caught.state.phase).toBe("caught");
    expect(eventsOf(caught.events, "catCaught")).toEqual([{ type: "catCaught", by: "hunter" }]);

    const frozen = run({ ...s, state: caught.state }, 45);
    expect(frozen.states[43]!.phase).toBe("caught");
    expect(frozen.states[43]!.cat).toEqual(caught.state.cat);
    expect(frozen.state.phase).toBe("fainting");
    expect(eventsOf(frozen.events, "faint")).toHaveLength(1);

    const fainted = run({ ...s, state: frozen.state }, 90);
    expect(fainted.states[88]!.phase).toBe("fainting");
    expect(fainted.events).toEqual([{ type: "lifeLost", livesLeft: 2 }]);
    const after = fainted.state;
    expect(after.phase).toBe("ready");
    expect(after.lives).toBe(2);
    expect(after.caughtBy).toBeNull();
    expect(after.release).toEqual({ useGlobal: true, globalCount: 0, idleTicks: 0, holdTicks: 90 });
    expect(after.cat.pos).toEqual(tileCentre(maze.catStart));
    expect(after.cat.ink).toBe(1);
    expect(shark(after, "hunter").pos).toEqual(tileCentre(maze.hunterStart));
    expect(after.sharks.slice(1).every((x) => x.status === "den")).toBe(true);

    // The ready after a death is 90 ticks and does not announce a level.
    const ready = run({ ...s, state: after }, 90);
    expect(ready.events).toEqual([{ type: "play" }]);
    expect(ready.state.phase).toBe("playing");
  });

  it("ends the game when the last life faints, and then does nothing", () => {
    const s = doomed(1);
    const r = run(s, 1 + 45 + 90);
    expect(r.state.phase).toBe("over");
    expect(r.state.lives).toBe(0);
    expect(eventsOf(r.events, "gameOver")).toEqual([{ type: "gameOver", score: 0 }]);
    const after = step(r.state, maze, { dir: "left", ink: true });
    expect(after.state).toBe(r.state);
    expect(after.events).toEqual([]);
  });

  it("clears the level when the last food goes, paying 500 + 100 per life", () => {
    const s = playing(FIXTURE_MAZE);
    const crumb = maze.crumbTiles.find((i) => i === 23 * 27 + 12)!;
    const food = s.state.food.map((_, i) => (i === crumb ? 1 : 0));
    const state: GameState = { ...s.state, food, crumbsLeft: 1, catnipLeft: 0 };
    const r = run({ ...s, state }, 10);
    const cleared = eventsOf(r.events, "levelCleared");
    expect(cleared).toEqual([{ type: "levelCleared", level: 1, bonus: 800 }]);
    expect(r.state.phase).toBe("cleared");
    expect(r.state.score).toBe(10 + 800);
    // phaseTicks keeps counting in cleared; nothing else moves.
    const later = run({ ...s, state: r.state }, 5);
    expect(later.state.phaseTicks).toBe(r.state.phaseTicks + 5);
    expect(later.state.cat).toEqual(r.state.cat);
  });

  it("throws when stepped with a different maze", () => {
    const g = createGame({ seed: 1, maze });
    expect(() => step(g, parseMaze(LATTICE_MAZE), NO_INPUT)).toThrow(/maze "lattice"/);
  });
});

describe("advanceLevel", () => {
  it("starts the next level on the given maze, carrying score, lives, extra-life progress and the PRNG", () => {
    const lattice = parseMaze(LATTICE_MAZE);
    const done: GameState = { ...createGame({ seed: 9, maze }), phase: "cleared", score: 12_345, lives: 4, extraLivesAwarded: 1, rng: 777 };
    const next = advanceLevel(done, lattice);
    expect(next).toMatchObject({ level: 2, mazeId: "lattice", phase: "ready", phaseTicks: 0, levelTicks: 0, score: 12_345, lives: 4, extraLivesAwarded: 1, rng: 777, seed: 9 });
    expect(next.crumbsLeft).toBe(259);
    expect(next.bonusesSpawned).toBe(0);
    expect(next.wave.ticksLeft).toBe(tuningFor(2).waves[0]);
    expect(step(next, lattice, NO_INPUT).events).toEqual([{ type: "levelStarted", level: 2 }]);
  });

  it("refuses to run after game over", () => {
    expect(() => advanceLevel({ ...createGame({ seed: 1, maze }), phase: "over" }, maze)).toThrow();
  });
});

describe("extra lives (SPEC §3.11)", () => {
  function scoring(score: number, lives: number, awarded: number): GameState {
    const s = playing(FIXTURE_MAZE, { lives });
    // The cat eats the crumb on (12, 23) a few ticks in: +10.
    return { ...withCat(s.state, {}), score, extraLivesAwarded: awarded };
  }

  it("pays a life at 10,000, 40,000 and every 40,000 after", () => {
    const r = run({ maze, state: scoring(9_995, 3, 0) }, 10);
    expect(eventsOf(r.events, "extraLife")).toEqual([{ type: "extraLife", lives: 4 }]);
    expect(r.state.extraLivesAwarded).toBe(1);
    const r2 = run({ maze, state: scoring(39_995, 3, 1) }, 10);
    expect(r2.state.lives).toBe(4);
    const r3 = run({ maze, state: scoring(79_995, 3, 2) }, 10);
    expect(r3.state.lives).toBe(4);
    const none = run({ maze, state: scoring(50_000, 3, 2) }, 10);
    expect(none.state.lives).toBe(3);
  });

  it("caps lives at 5 but still counts the threshold as paid", () => {
    const r = run({ maze, state: scoring(9_995, 5, 0) }, 10);
    expect(r.state.lives).toBe(5);
    expect(r.state.extraLivesAwarded).toBe(1);
    expect(eventsOf(r.events, "extraLife")).toEqual([]);
  });
});

describe("hud", () => {
  it("summarises score, lives, level, ink, crumbs and the daze", () => {
    const g = createGame({ seed: 1, maze });
    expect(hud(g)).toEqual({ score: 0, lives: 3, level: 1, ink: 1, crumbsLeft: 257, dazed: false, dazeFlashing: false });
    expect(hud({ ...g, daze: { ticksLeft: 200, chain: 0 } })).toMatchObject({ dazed: true, dazeFlashing: false });
    expect(hud({ ...g, daze: { ticksLeft: 90, chain: 0 } })).toMatchObject({ dazed: true, dazeFlashing: true });
  });
});

describe("tuningFor (SPEC §3.11)", () => {
  it("follows the speed table", () => {
    const row = (l: number) => {
      const t = tuningFor(l);
      return [t.catSpeed, t.catDazeSpeed, t.sharkSpeed, t.sharkDazedSpeed, t.sharkSlowSpeed, t.sharkReturnSpeed];
    };
    expect(row(1)).toEqual([90, 95, 82, 50, 48, 150]);
    expect(row(2)).toEqual([95, 100, 88, 54, 52, 150]);
    expect(row(4)).toEqual([95, 100, 88, 54, 52, 150]);
    expect(row(5)).toEqual([100, 100, 94, 58, 55, 150]);
    expect(row(12)).toEqual([100, 100, 94, 58, 55, 150]);
    expect(row(13)).toEqual([100, 100, 97, 58, 55, 150]);
    expect(row(99)).toEqual([100, 100, 97, 58, 55, 150]);
  });

  it("follows the daze table, with a warning of at most 1.5 s", () => {
    const daze = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 17, 40].map((l) => tuningFor(l).dazeTicks);
    expect(daze).toEqual([420, 360, 300, 270, 240, 210, 180, 180, 150, 150, 120, 120, 90, 90, 60, 60]);
    expect(tuningFor(1).dazeWarnTicks).toBe(90);
    expect(tuningFor(17).dazeWarnTicks).toBe(30);
  });

  it("follows the wave, release and idle tables", () => {
    expect(tuningFor(1).waves).toEqual([6, 18, 6, 18, 4, 20, 3, 40, 2].map((s) => s * 60));
    expect(tuningFor(3).waves).toEqual([5, 20, 5, 20, 3, 25, 2, 40, 2].map((s) => s * 60));
    expect(tuningFor(5).waves).toEqual([4, 22, 4, 22, 3, 30, 2, 40, 2].map((s) => s * 60));
    expect([1, 2, 3, 4, 9].map((l) => tuningFor(l).releaseDots)).toEqual([
      [0, 15, 30],
      [0, 8, 18],
      [0, 0, 8],
      [0, 0, 0],
      [0, 0, 0],
    ]);
    expect([4, 5].map((l) => tuningFor(l).idleReleaseTicks)).toEqual([240, 180]);
  });

  it("derives the frenzy speeds from the cat's", () => {
    expect([1, 2, 5].map((l) => [tuningFor(l).frenzy1Speed, tuningFor(l).frenzy2Speed])).toEqual([
      [90, 95],
      [95, 100],
      [100, 105],
    ]);
  });

  it("is total: anything below level 1 reads as level 1", () => {
    expect(tuningFor(0).level).toBe(1);
    expect(tuningFor(-3).catSpeed).toBe(90);
    expect(tuningFor(Number.NaN).level).toBe(1);
  });
});
