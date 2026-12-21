// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FIXTURE_MAZE } from "./testing/fixtures";
import { eventsOf, noFood, parkSharks, playing, run, shark, withCat, withShark, type Scenario } from "./testing/scenario";
import { frenzyThresholds, tuningFor } from "./tuning";
import type { GameState } from "./types";

/** FIXTURE with the cat swimming harmlessly (no food), every shark but Gnash parked, Gnash far off. */
function calm(patch: (s: GameState) => GameState = (s) => s, level = 1): Scenario {
  const s = playing(FIXTURE_MAZE, { level });
  const state = withShark(noFood(parkSharks(withCat(s.state, { tile: { x: 13, y: 23 } }), ["hunter"])), "hunter", {
    tile: { x: 1, y: 1 },
    dir: "down",
    planned: "down",
  });
  return { ...s, state: patch(state) };
}

describe("waves (SPEC §3.5)", () => {
  it("runs level 1's schedule from patrol, emitting each change", () => {
    const waves = tuningFor(1).waves;
    // Everyone parked, so nothing can catch the cat and reset the clock.
    const r = run(calm((s) => parkSharks(s)), waves[0]! + waves[1]! + 1);
    expect(r.states[waves[0]! - 2]!.wave.mode).toBe("patrol");
    expect(r.states[waves[0]! - 1]!.wave).toEqual({ mode: "hunt", index: 1, ticksLeft: waves[1] });
    expect(r.states[waves[0]! + waves[1]! - 1]!.wave.mode).toBe("patrol");
    expect(eventsOf(r.events, "waveChanged").map((e) => e.mode)).toEqual(["hunt", "patrol"]);
  });

  it("loops the last two entries forever (D7)", () => {
    const waves = tuningFor(1).waves;
    const last = waves.length - 1;
    const r = run(calm((s) => ({ ...s, wave: { mode: "patrol", index: last, ticksLeft: 1 } })), 1);
    expect(r.state.wave).toEqual({ mode: "hunt", index: last - 1, ticksLeft: waves[last - 1] });
    const r2 = run(calm((s) => ({ ...s, wave: { mode: "hunt", index: last - 1, ticksLeft: 1 } })), 1);
    expect(r2.state.wave).toEqual({ mode: "patrol", index: last, ticksLeft: waves[last] });
  });

  it("flags only active sharks for the reversal", () => {
    const r = run(calm((s) => ({ ...s, wave: { mode: "patrol", index: 0, ticksLeft: 1 } })), 1);
    expect(shark(r.state, "hunter").reverse).toBe(true);
    expect(shark(r.state, "ambusher").reverse).toBe(false);
  });
});

describe("frenzy (SPEC §3.5)", () => {
  const total = FIXTURE_MAZE.rows.join("").split("").filter((c) => ".<>^v".includes(c)).length;

  it("enters stage 1 at ceil(total × fraction) crumbs left and stage 2 at half that, once each", () => {
    const { stage1, stage2 } = frenzyThresholds(total, tuningFor(1));
    expect(stage1).toBe(Math.ceil(total * 0.1));
    expect(stage2).toBe(Math.ceil(stage1 / 2));
    const one = run(calm((s) => ({ ...s, crumbsLeft: stage1 + 1 })), 3);
    expect(one.state.frenzy).toBe(0);
    const two = run(calm((s) => ({ ...s, crumbsLeft: stage1 })), 3);
    expect(two.state.frenzy).toBe(1);
    expect(eventsOf(two.events, "frenzy")).toEqual([{ type: "frenzy", stage: 1 }]);
    const three = run(calm((s) => ({ ...s, crumbsLeft: stage2, frenzy: 1 })), 3);
    expect(eventsOf(three.events, "frenzy")).toEqual([{ type: "frenzy", stage: 2 }]);
  });

  it("speeds Gnash to the cat's speed, then 5% past it", () => {
    const { stage1, stage2 } = frenzyThresholds(total, tuningFor(1));
    const swum = (frenzy: 0 | 1 | 2, crumbsLeft: number) => {
      const r = run(calm((s) => ({ ...s, frenzy, crumbsLeft })), 10);
      return shark(r.state, "hunter").pos.y - (1 * 480 + 240);
    };
    expect(swum(0, total)).toBe(Math.floor((10 * 64 * 82) / 100));
    expect(swum(1, stage1)).toBe(Math.floor((10 * 64 * 90) / 100));
    expect(swum(2, stage2)).toBe(Math.floor((10 * 64 * 95) / 100));
  });

  it("stays off while the den is on the global counter", () => {
    const { stage2 } = frenzyThresholds(total, tuningFor(1));
    // Nub waits (held in the den), so the global counter stays on.
    const waiting = (s: GameState) => withShark(s, "shy", { revive: 0 });
    const r = run(calm((s) => ({ ...waiting(s), crumbsLeft: stage2, release: { ...s.release, useGlobal: true, holdTicks: 999 } })), 3);
    expect(r.state.frenzy).toBe(0);
  });

  it("uses a larger fraction on later levels, capped at 25%", () => {
    expect(tuningFor(2).frenzyFraction).toBe(0.12);
    expect(tuningFor(8).frenzyFraction).toBe(0.24);
    expect(tuningFor(30).frenzyFraction).toBe(0.25);
    expect(frenzyThresholds(250, tuningFor(2)).stage1).toBe(30);
  });
});
