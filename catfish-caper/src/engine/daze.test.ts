// @vitest-environment node
import { describe, expect, it } from "vitest";

import { tileCentre } from "./grid";
import { boardFixture, FIXTURE_MAZE } from "./testing/fixtures";
import { eventsOf, noFood, parkSharks, playing, run, runUntil, shark, withCat, withShark, type Scenario } from "./testing/scenario";
import { tuningFor } from "./tuning";
import { SHARK_ORDER, type GameState, type Point } from "./types";

/** FIXTURE with every shark active in the open, food emptied, the cat swimming left along row 5. */
function open(patch: (s: GameState) => GameState): Scenario {
  const s = playing(FIXTURE_MAZE);
  let state = noFood(withCat(s.state, { tile: { x: 13, y: 5 }, dir: "left" }));
  state = { ...state, sharks: state.sharks.map((x) => ({ ...x, status: "active" as const, pos: tileCentre({ x: 1, y: 28 }), dir: "right" as const, planned: "right" as const })) };
  return { ...s, state: patch(state) };
}

const dazing = (s: GameState, ticksLeft = 300): GameState => ({ ...s, daze: { ticksLeft, chain: 0 } });

function near(cat: Point, dx: number): Point {
  return { x: cat.x + dx, y: cat.y };
}

describe("catnip and the daze (SPEC §3.6)", () => {
  const NIP = boardFixture(["##############", "#            #", "# ########## #", "#Co.o        #", "##############"]);

  it("dazes sharks in the den, leaving and active, but not returning ones", () => {
    const s = playing(NIP);
    const state = withShark(
      withShark(withShark(withCat(s.state, { dir: "right" }), "ambusher", { status: "leaving" }), "pincer", {
        status: "returning",
        planned: "left",
      }),
      "hunter",
      { tile: { x: 10, y: 1 }, dir: "left", planned: "left" },
    );
    const r = runUntil({ ...s, state }, (_, ev) => ev.some((e) => e.type === "catnipEaten"), 30);
    expect(SHARK_ORDER.map((k) => shark(r.state, k).dazed)).toEqual([true, true, false, true]);
    expect(r.state.daze).toEqual({ ticksLeft: tuningFor(1).dazeTicks - 1, chain: 0 });
  });

  it("warns at dazeWarnTicks and ends at 0, clearing every shark's daze and the chain", () => {
    const t = tuningFor(1);
    const s = open((st) => ({ ...dazing(st, t.dazeWarnTicks + 2), sharks: st.sharks.map((x) => ({ ...x, dazed: true })) }));
    const r = run(s, t.dazeWarnTicks + 2);
    expect(eventsOf(r.events, "dazeWarning")).toHaveLength(1);
    expect(r.states.findIndex((st) => st.daze.ticksLeft === t.dazeWarnTicks)).toBe(1);
    expect(eventsOf(r.events, "dazeEnded")).toHaveLength(1);
    expect(r.state.sharks.every((x) => !x.dazed)).toBe(true);
    expect(r.state.daze).toEqual({ ticksLeft: 0, chain: 0 });
  });

  it("restarts a running daze and its chain on a second catnip (D18)", () => {
    const s = playing(NIP);
    const state = withCat({ ...s.state, daze: { ticksLeft: 10, chain: 2 } }, { dir: "right" });
    const r = runUntil({ ...s, state }, (_, ev) => ev.some((e) => e.type === "catnipEaten"), 30);
    expect(r.state.daze.chain).toBe(0);
    expect(r.state.daze.ticksLeft).toBe(tuningFor(1).dazeTicks - 1);
  });

  it("pauses the wave clock while a daze runs", () => {
    const s = open((st) => dazing({ ...st, wave: { mode: "patrol", index: 0, ticksLeft: 5 } }, 100));
    const r = run(s, 50);
    expect(r.state.wave.ticksLeft).toBe(5);
    expect(eventsOf(r.events, "waveChanged")).toHaveLength(0);
  });
});

describe("eating sharks (SPEC §3.3, §3.6)", () => {
  it("scores a chain of 100, 200, 400 and 800, then a 1,000 sweep", () => {
    const s = open((st) =>
      dazing({ ...st, sharks: st.sharks.map((x) => ({ ...x, dazed: true, pos: st.cat.pos, dir: "left", planned: "left" })) }),
    );
    const r = run(s, 1);
    expect(eventsOf(r.events, "sharkEaten").map((e) => [e.kind, e.chain, e.points])).toEqual([
      ["hunter", 1, 100],
      ["ambusher", 2, 200],
      ["pincer", 3, 400],
      ["shy", 4, 800],
    ]);
    expect(eventsOf(r.events, "sweep")).toEqual([{ type: "sweep", points: 1000 }]);
    expect(r.state.score).toBe(2500);
    expect(r.state.sharks.every((x) => x.status === "returning" && !x.dazed)).toBe(true);
  });

  it("eats within 0.75 tile and not beyond", () => {
    // Both swim left: the cat (at her dazing speed) closes 60 units, the dazed Gnash opens 32: the gap shrinks by 28.
    const at = (d: number) =>
      open((st) => dazing(withShark(st, "hunter", { pos: near(st.cat.pos, -d), dir: "left", planned: "left", dazed: true })));
    expect(eventsOf(run(at(388), 1).events, "sharkEaten")).toHaveLength(1);
    expect(eventsOf(run(at(389), 1).events, "sharkEaten")).toHaveLength(0);
  });

  it("resolves every eat before any catch on the same tick", () => {
    const s = open((st) =>
      dazing(
        withShark(withShark(st, "ambusher", { pos: st.cat.pos, dazed: true }), "hunter", {
          pos: near(st.cat.pos, -200),
          dir: "right",
          planned: "right",
        }),
      ),
    );
    const r = run(s, 1);
    expect(r.events.map((e) => e.type).filter((t) => t === "sharkEaten" || t === "catCaught")).toEqual([
      "sharkEaten",
      "catCaught",
    ]);
    expect(r.state.phase).toBe("caught");
    expect(r.state.caughtBy).toBe("hunter");
  });
});

describe("catches (SPEC §3.3)", () => {
  function gap(dx: number, patch: object = {}): Scenario {
    return open((st) => parkSharks(withShark(st, "hunter", { pos: near(st.cat.pos, dx), dir: "left", planned: "left", ...patch }), ["hunter"]));
  }

  it("catches within 0.55 tile, measured after both have moved", () => {
    // Both swim left: the cat closes 57 units and Gnash opens 52, so the gap shrinks by 5.
    expect(run(gap(-269), 1).state.phase).toBe("caught");
    expect(run(gap(-270), 1).state.phase).toBe("playing");
  });

  it("never catches while a newly released shark's grace runs", () => {
    const r = run(gap(0, { grace: 10 }), 1);
    expect(r.state.phase).toBe("playing");
  });

  it("lets a blind shark catch", () => {
    const s = gap(0);
    const inked = { ...s, state: { ...s.state, ink: { tile: { x: 13, y: 5 }, ticksLeft: 100 } } };
    const r = run(inked, 1);
    expect(shark(r.state, "hunter").blind).toBe(true);
    expect(r.state.phase).toBe("caught");
  });

  it("measures across the tunnel's wrap", () => {
    const s = playing(FIXTURE_MAZE);
    const left = tileCentre({ x: 0, y: 12 });
    const right = tileCentre({ x: 26, y: 12 });
    const state = withShark(parkSharks(withCat(s.state, { pos: { x: left.x - 200, y: left.y }, dir: "left" }), ["hunter"]), "hunter", {
      pos: { x: right.x + 150, y: right.y },
      dir: "right",
      planned: "right",
    });
    expect(run({ ...s, state }, 1).state.phase).toBe("caught");
  });

  it("detects a head-on meeting at every sub-tile phase offset, before the two can pass", () => {
    const LONG = boardFixture(["##########################", "#                        #", "# ###################### #", "#C                       #", "##########################"]);
    for (const level of [1, 5, 13]) {
      for (let phase = 0; phase < 480; phase += 15) {
        const s = playing(LONG, { level });
        const catX = tileCentre({ x: 3, y: 1 }).x + phase;
        const state = withShark(
          parkSharks(withCat(s.state, { pos: { x: catX, y: tileCentre({ x: 3, y: 1 }).y }, dir: "right" }), ["hunter"]),
          "hunter",
          { pos: { x: tileCentre({ x: 20, y: 1 }).x - phase, y: tileCentre({ x: 20, y: 1 }).y }, dir: "left", planned: "left" },
        );
        const r = runUntil({ ...s, state }, (st) => st.phase !== "playing" || st.cat.pos.x >= shark(st, "hunter").pos.x, 400);
        expect(r.state.phase, `level ${level}, phase ${phase}`).toBe("caught");
      }
    }
  });
});
