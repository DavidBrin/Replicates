// @vitest-environment node
import { describe, expect, it } from "vitest";

import { tileCentre } from "./grid";
import { advanceCarry, withCurrent } from "./movement";
import { boardFixture, FIXTURE_MAZE } from "./testing/fixtures";
import { eventsOf, noFood, parkSharks, playing, run, runUntil, withCat, type Scenario } from "./testing/scenario";
import { tuningFor } from "./tuning";
import { NO_INPUT, type Dir } from "./types";

/** A plus-shaped junction at (4, 3) with a ring around it; no food, so nothing pauses the cat. */
const PLUS = boardFixture([
  "#########",
  "#       #",
  "# ## ## #",
  "#   C   #",
  "# ## ## #",
  "#       #",
  "#########",
]);

/** A long loop: no junction along row 3 between its two ends. */
const LONG = boardFixture([
  "##############",
  "#            #",
  "# ########## #",
  "#C           #",
  "##############",
]);

const C = tileCentre({ x: 4, y: 3 });
const go = (dir: Dir) => ({ dir, ink: false });

function at(x: number, y: number, dir: Dir, extra: object = {}): Scenario {
  const s = playing(PLUS);
  return { ...s, state: withCat(s.state, { pos: { x, y }, dir, ...extra }) };
}

describe("speed and the carry (SPEC §3.1)", () => {
  it("moves 64·p/100 units a tick in integers, carrying the remainder exactly", () => {
    let carry = 0;
    let total = 0;
    for (let i = 0; i < 100; i++) {
      const r = advanceCarry(carry, 90);
      expect(Number.isInteger(r.move)).toBe(true);
      expect(r.carry).toBeGreaterThanOrEqual(0);
      expect(r.carry).toBeLessThan(100);
      carry = r.carry;
      total += r.move;
    }
    expect(total).toBe(5760);
  });

  it("scales by 1.25 with a current, 0.75 against it and 1 across it, rounded", () => {
    const def = boardFixture(["#######", "#C>>> #", "#######"]);
    const s = playing(def);
    const tile = { x: 2, y: 1 };
    expect(withCurrent(s.maze, tile, "right", 82)).toBe(103); // 102.5 rounds up
    expect(withCurrent(s.maze, tile, "left", 82)).toBe(62); // 61.5 rounds up
    expect(withCurrent(s.maze, tile, "up", 82)).toBe(82);
    expect(withCurrent(s.maze, { x: 1, y: 1 }, "right", 82)).toBe(82);
  });

  it("swims the cat at her level speed, and faster with the flow", () => {
    const still = run(at(C.x, C.y, "left"), 10);
    expect(still.state.cat.pos.x).toBe(C.x - 576);
    const def = boardFixture(["#########", "#C>>>>> #", "#########"]);
    const s = playing(def);
    const from = tileCentre({ x: 3, y: 1 });
    // No crumbs, so no eat pause: 90% × 1.25 = 112.5, rounded to 113% = 72.32 units a tick.
    const start = { ...withCat(s.state, { pos: from, dir: "right" }), food: s.state.food.map(() => 0) };
    const flowing = run({ ...s, state: start }, 5);
    expect(flowing.state.cat.pos.x - from.x).toBe(Math.floor((5 * 64 * 113) / 100));
    const against = run({ ...s, state: withCat(start, { dir: "left" }) }, 5);
    expect(from.x - against.state.cat.pos.x).toBe(Math.floor((5 * 64 * 68) / 100));
  });
});

describe("the cat (SPEC §3.2)", () => {
  it("buffers a turn for 24 ticks and drops it after", () => {
    const base = playing(LONG);
    const s = { ...base, state: withCat(base.state, { tile: { x: 2, y: 3 }, dir: "right" }) };
    const one = run(s, 1, go("up"));
    expect(one.state.cat.wantDir).toBe("up");
    expect(one.state.cat.wantTicks).toBe(24);
    const later = run({ ...s, state: one.state }, 23);
    expect(later.state.cat.wantDir).toBe("up");
    const expired = run({ ...s, state: later.state }, 1);
    expect(expired.state.cat.wantDir).toBeNull();
  });

  it("takes a buffered turn at the next junction it reaches within the buffer", () => {
    // 1.5 tiles short of the junction: about 13 ticks to its cornering window.
    const s = at(C.x - 720, C.y, "right");
    const r = run(s, 30, (_, tick) => (tick === 0 ? go("up") : NO_INPUT));
    expect(r.state.cat.dir).toBe("up");
  });

  it("forgets a turn pressed too long before the junction", () => {
    // The only way up is ten tiles on: far more than 24 ticks away at 57.6 units a tick.
    const base = playing(LONG);
    const s = { ...base, state: withCat(base.state, { tile: { x: 2, y: 3 }, dir: "right" }) };
    const r = run(s, 120, (_, tick) => (tick === 0 ? go("up") : NO_INPUT));
    expect(r.state.cat.dir).toBe("right");
    expect(r.state.cat.moving).toBe(false);
    expect(r.state.cat.pos).toEqual(tileCentre({ x: 12, y: 3 }));
  });

  it("reverses at once, mid-tile", () => {
    const r = run(at(C.x + 100, C.y, "right"), 1, go("left"));
    expect(r.state.cat.dir).toBe("left");
    expect(r.state.cat.wantDir).toBeNull();
    expect(r.state.cat.pos.x).toBe(C.x + 100 - 57);
  });

  it("corners within 96 units before the centre, cutting the corner diagonally", () => {
    const r = run(at(C.x - 96, C.y, "right"), 1, go("up"));
    expect(r.state.cat.dir).toBe("up");
    expect(r.state.cat.pos).toEqual({ x: C.x - 96 + 57, y: C.y - 57 });
    const r2 = run({ ...at(C.x, C.y, "up"), state: r.state }, 2);
    expect(r2.state.cat.pos.x).toBe(C.x); // back on the lane's centreline
  });

  it("corners within 96 units after the centre too", () => {
    const r = run(at(C.x + 96, C.y, "right"), 1, go("down"));
    expect(r.state.cat.dir).toBe("down");
    expect(r.state.cat.pos).toEqual({ x: C.x + 96 - 57, y: C.y + 57 });
  });

  it("does not corner from 97 units away, but keeps the turn buffered", () => {
    const before = run(at(C.x - 97, C.y, "right"), 1, go("up"));
    expect(before.state.cat.dir).toBe("right");
    expect(before.state.cat.wantDir).toBe("up");
    const after = run(at(C.x + 97, C.y, "right"), 1, go("up"));
    expect(after.state.cat.dir).toBe("right");
  });

  it("does not turn into a wall", () => {
    const left = tileCentre({ x: 2, y: 3 });
    const r = run(at(left.x, left.y, "right"), 1, go("up"));
    expect(r.state.cat.dir).toBe("right");
  });

  it("stops on the centre of a tile whose next tile is a wall, then turns into any open way", () => {
    const corner = tileCentre({ x: 1, y: 3 });
    const r = runUntil(at(C.x, C.y, "left"), (st) => !st.cat.moving, 200);
    expect(r.state.cat.pos).toEqual(corner);
    const still = run({ ...at(0, 0, "left"), state: r.state }, 5);
    expect(still.state.cat.pos).toEqual(corner);
    const turned = run({ ...at(0, 0, "left"), state: r.state }, 1, go("down"));
    expect(turned.state.cat.dir).toBe("down");
    expect(turned.state.cat.moving).toBe(true);
    expect(turned.state.cat.pos.y).toBeGreaterThan(corner.y);
  });

  it("wraps through a tunnel row to the other side", () => {
    const s = playing(FIXTURE_MAZE);
    const start = withCat(noFood(parkSharks(s.state)), { tile: { x: 1, y: 12 }, dir: "left" });
    const r = run({ ...s, state: start }, 20);
    expect(r.state.cat.pos.y).toBe(tileCentre({ x: 0, y: 12 }).y);
    expect(r.state.cat.pos.x).toBeGreaterThan(tileCentre({ x: 25, y: 12 }).x);
    expect(r.states.every((st) => st.cat.pos.x >= 0 && st.cat.pos.x < 27 * 480)).toBe(true);
  });

  it("never swims into the door", () => {
    // The stock den's doorstep is (22, 24), with the door below it.
    const s = playing(PLUS);
    const start = withCat(parkSharks(s.state), { tile: { x: 22, y: 24 }, dir: "down" });
    const r = run({ ...s, state: start }, 30);
    expect(r.state.cat.pos).toEqual(tileCentre({ x: 22, y: 24 }));
    expect(r.state.cat.moving).toBe(false);
  });
});

describe("eating (SPEC §3.2 step 6)", () => {
  const FOOD = boardFixture(["##########", "#C.o.....#", "#        #", "##########"]);

  it("scores a crumb, then pauses one tick", () => {
    const s = playing(FOOD);
    const start = { ...s, state: withCat(s.state, { dir: "right" }) };
    const r = runUntil(start, (_, ev) => ev.some((e) => e.type === "crumbEaten"), 20);
    expect(r.state.score).toBe(10);
    expect(r.state.crumbsLeft).toBe(s.state.crumbsLeft - 1);
    expect(eventsOf(r.events, "crumbEaten")[0]).toEqual({ type: "crumbEaten", tile: { x: 2, y: 1 }, eatenThisLevel: 1 });
    expect(r.state.cat.eatPause).toBe(1);
    const paused = run({ ...s, state: r.state }, 1);
    expect(paused.state.cat.pos).toEqual(r.state.cat.pos);
    const moving = run({ ...s, state: paused.state }, 1);
    expect(moving.state.cat.pos.x).toBeGreaterThan(r.state.cat.pos.x);
  });

  it("scores catnip, pauses three ticks, starts a daze and refills the ink", () => {
    const s = playing(FOOD);
    const start = { ...s, state: withCat(s.state, { dir: "right", ink: 0 }) };
    const r = runUntil(start, (_, ev) => ev.some((e) => e.type === "catnipEaten"), 40);
    expect(r.state.score).toBe(60);
    expect(r.state.catnipLeft).toBe(0);
    expect(r.state.cat.eatPause).toBe(3);
    expect(r.state.cat.ink).toBe(1);
    expect(r.state.daze.ticksLeft).toBe(tuningFor(1).dazeTicks - 1);
    const paused = run({ ...s, state: r.state }, 3);
    expect(paused.states.every((st) => st.cat.pos.x === r.state.cat.pos.x)).toBe(true);
  });

  it("swims at the dazing speed while a daze runs", () => {
    const s = playing(PLUS);
    const dazed = { ...s, state: { ...withCat(s.state, { dir: "left" }), daze: { ticksLeft: 300, chain: 0 } } };
    const r = run(dazed, 10);
    expect(C.x - r.state.cat.pos.x).toBe(Math.floor((10 * 64 * tuningFor(1).catDazeSpeed) / 100));
  });
});
