// @vitest-environment node
import { describe, expect, it } from "vitest";

import { tileCentre, tileOf } from "./grid";
import { inkCovers } from "./sharks";
import { FIXTURE_MAZE } from "./testing/fixtures";
import { eventsOf, noFood, parkSharks, playing, run, runUntil, shark, withCat, withShark, type Scenario } from "./testing/scenario";
import { tuningFor } from "./tuning";
import type { GameState } from "./types";

/** FIXTURE, every shark parked, the cat swimming left on row 23 through its crumbs. */
function quiet(patch: (s: GameState) => GameState = (s) => s, level = 1): Scenario {
  const s = playing(FIXTURE_MAZE, { level });
  return { ...s, state: patch(parkSharks(s.state)) };
}

const ink = { dir: null, ink: true } as const;

describe("the bubble treasure (SPEC §3.7)", () => {
  const total = 257;

  it("appears on its spawn heading left when 30% of the crumbs are eaten, and again at 70%, at most twice", () => {
    const due30 = Math.floor(total * 0.3);
    const before = run(quiet((s) => noFood({ ...s, crumbsLeft: total - due30 + 1 })), 2);
    expect(before.state.bonus).toBeNull();
    const at = run(quiet((s) => noFood({ ...s, crumbsLeft: total - due30 })), 1);
    expect(eventsOf(at.events, "bonusAppeared")).toEqual([{ type: "bonusAppeared", kind: "shell" }]);
    expect(at.state.bonus?.pos).toEqual(tileCentre({ x: 13, y: 15 }));
    expect(at.state.bonus?.dir).toBe("left");
    expect(at.state.bonus?.points).toBe(100);
    expect(at.state.bonusesSpawned).toBe(1);
    const second = run(quiet((s) => noFood({ ...s, crumbsLeft: total - Math.floor(total * 0.7), bonusesSpawned: 1 })), 1);
    expect(second.state.bonus).not.toBeNull();
    const third = run(quiet((s) => noFood({ ...s, crumbsLeft: 1, bonusesSpawned: 2 })), 5);
    expect(third.state.bonus).toBeNull();
  });

  it("drifts at 40% over cat water and pops after 600 ticks", () => {
    const start = run(quiet((s) => noFood({ ...s, crumbsLeft: total - 77 })), 1);
    const r = run({ ...quiet(), state: start.state }, 600);
    expect(eventsOf(r.events, "bonusPopped")).toHaveLength(1);
    expect(r.states[598]!.bonus).not.toBeNull();
    expect(r.state.bonus).toBeNull();
    const m = quiet().maze;
    for (const st of r.states.slice(0, 598)) {
      const t = tileOf(st.bonus!.pos);
      expect(m.cells[t.y * 27 + t.x]).toBe("path");
    }
  });

  it("pays its points when the cat swims within 0.75 tile", () => {
    const s = quiet((st) => noFood(withCat({ ...st, crumbsLeft: total - 77 }, { tile: { x: 10, y: 15 }, dir: "right" })), 3);
    const r = runUntil(s, (_, ev) => ev.some((e) => e.type === "bonusEaten"), 60);
    const eaten = eventsOf(r.events, "bonusEaten");
    expect(eaten).toHaveLength(1);
    expect(eaten[0]).toMatchObject({ kind: "sandDollar", points: 400 });
    expect(r.state.score).toBe(400);
    expect(r.state.bonus).toBeNull();
  });

  it("follows the level for its kind and points", () => {
    expect([1, 2, 9, 10, 25].map((l) => [tuningFor(l).bonusKind, tuningFor(l).bonusPoints])).toEqual([
      ["shell", 100],
      ["starfish", 200],
      ["crown", 3200],
      ["trident", 5000],
      ["trident", 5000],
    ]);
  });
});

describe("ink (SPEC §3.7)", () => {
  it("lays one cloud on the cat's tile, once per life", () => {
    const r = run(quiet(), 2, ink);
    expect(eventsOf(r.events, "inkReleased")).toEqual([{ type: "inkReleased", tile: { x: 13, y: 23 } }]);
    expect(r.state.cat.ink).toBe(0);
    expect(r.state.ink).toEqual({ tile: { x: 13, y: 23 }, ticksLeft: 179 });
  });

  it("fades after 180 ticks", () => {
    const r = run(quiet(), 181, (_, tick) => ({ dir: null, ink: tick === 0 }));
    // Laid on the first tick, it ages through the next 180.
    expect(r.states[179]!.ink).not.toBeNull();
    expect(r.states[180]!.ink).toBeNull();
    expect(eventsOf(r.events, "inkFaded")).toHaveLength(1);
  });

  it("replaces an old cloud with a new one", () => {
    const s = quiet((st) => withCat({ ...st, ink: { tile: { x: 1, y: 1 }, ticksLeft: 100 } }, { ink: 1 }));
    const r = run(s, 1, ink);
    expect(r.state.ink?.tile).toEqual({ x: 13, y: 23 });
  });

  it("covers path tiles within Manhattan distance 2", () => {
    const m = quiet().maze;
    const cloud = { tile: { x: 6, y: 5 }, ticksLeft: 10 };
    expect(inkCovers(m, cloud, { x: 8, y: 5 })).toBe(true);
    expect(inkCovers(m, cloud, { x: 6, y: 7 })).toBe(true);
    expect(inkCovers(m, cloud, { x: 9, y: 5 })).toBe(false);
    expect(inkCovers(m, cloud, { x: 7, y: 6 })).toBe(false); // a wall
    expect(inkCovers(m, null, { x: 6, y: 5 })).toBe(false);
  });

  it("blinds an active shark inside it: slow, and steering at random", () => {
    const s = quiet((st) =>
      noFood(
        withShark(parkSharks(st, ["hunter"]), "hunter", {
          tile: { x: 8, y: 5 },
          dir: "left",
          planned: "left",
          status: "active",
        }),
      ),
    );
    const clear = run(s, 1);
    const inked = run({ ...s, state: { ...s.state, ink: { tile: { x: 6, y: 5 }, ticksLeft: 100 } } }, 1);
    expect(shark(clear.state, "hunter").blind).toBe(false);
    expect(shark(inked.state, "hunter").blind).toBe(true);
    const moved = (st: GameState) => tileCentre({ x: 8, y: 5 }).x - shark(st, "hunter").pos.x;
    expect(moved(clear.state)).toBe(52);
    expect(moved(inked.state)).toBe(32);
    // Blind turns draw on the PRNG (the junction at (6, 5) is inside the cloud); clear-headed ones never do.
    const far = run({ ...s, state: { ...s.state, ink: { tile: { x: 6, y: 5 }, ticksLeft: 100 } } }, 40);
    expect(far.state.rng).not.toBe(s.state.rng);
    expect(run(s, 40).state.rng).toBe(s.state.rng);
  });
});
