// @vitest-environment node
import { describe, expect, it } from "vitest";

import { tileCentre, tileOf } from "./grid";
import { parseMaze } from "./maze";
import { planExit, sharkPercent, targetFor } from "./sharks";
import { createGame } from "./state";
import { boardFixture, FIXTURE_MAZE } from "./testing/fixtures";
import { eventsOf, parkSharks, playing, run, runUntil, shark, withCat, withShark } from "./testing/scenario";
import { tuningFor } from "./tuning";
import type { Dir, GameState, SharkKind, Tile } from "./types";
import { toWorld, type Ctx } from "./world";

const maze = parseMaze(FIXTURE_MAZE);

function ctxFor(level = 1): Ctx {
  return { maze, tuning: tuningFor(level), events: [], foodOwned: false, crumbEaten: false };
}

/** A hunting world with the cat on `cat` heading `dir`, and the Hunter on `hunter`. */
function hunting(cat: Tile, dir: Dir, hunter: Tile = { x: 13, y: 10 }): GameState {
  const base = createGame({ seed: 1, maze });
  const s = withShark(withCat(base, { tile: cat, dir }), "hunter", { tile: hunter });
  return { ...s, wave: { mode: "hunt", index: 1, ticksLeft: 999 } };
}

function target(state: GameState, kind: SharkKind): Tile {
  const world = toWorld(state);
  return targetFor(world, maze, world.sharks.find((s) => s.kind === kind)!);
}

describe("targets while hunting (SPEC §3.4)", () => {
  it("sends Gnash at the cat's tile", () => {
    expect(target(hunting({ x: 6, y: 5 }, "left"), "hunter")).toEqual({ x: 6, y: 5 });
  });

  it("sends Mallet three tiles ahead of the cat", () => {
    expect(target(hunting({ x: 13, y: 5 }, "right"), "ambusher")).toEqual({ x: 16, y: 5 });
    expect(target(hunting({ x: 13, y: 5 }, "left"), "ambusher")).toEqual({ x: 10, y: 5 });
  });

  it("steps Mallet's target back toward the cat until it is not a wall", () => {
    // (12, 11) is wall; (12, 10) is open water.
    expect(target(hunting({ x: 12, y: 8 }, "down"), "ambusher")).toEqual({ x: 12, y: 10 });
    // Clamped into the maze first, then stepped back from the border wall.
    expect(target(hunting({ x: 13, y: 28 }, "down"), "ambusher")).toEqual({ x: 13, y: 28 });
  });

  it("sends Jag to the cat's tile plus 1.25 × (cat − Gnash), rounded half away from zero", () => {
    expect(target(hunting({ x: 13, y: 5 }, "left", { x: 10, y: 5 }), "pincer")).toEqual({ x: 17, y: 5 }); // 3.75 → 4
    expect(target(hunting({ x: 13, y: 5 }, "left", { x: 11, y: 5 }), "pincer")).toEqual({ x: 16, y: 5 }); // 2.5 → 3
    expect(target(hunting({ x: 13, y: 5 }, "left", { x: 15, y: 5 }), "pincer")).toEqual({ x: 10, y: 5 }); // −2.5 → −3
    expect(target(hunting({ x: 13, y: 20 }, "left", { x: 13, y: 10 }), "pincer")).toEqual({ x: 13, y: 29 }); // clamped
  });

  it("sends Nub at the cat from farther than 6 tiles, and home to its corner inside that", () => {
    const far = withShark(hunting({ x: 1, y: 5 }, "left"), "shy", { tile: { x: 8, y: 5 }, status: "active" });
    expect(target(far, "shy")).toEqual({ x: 1, y: 5 });
    const near = withShark(hunting({ x: 1, y: 5 }, "left"), "shy", { tile: { x: 7, y: 5 }, status: "active" });
    expect(target(near, "shy")).toEqual({ x: 26, y: 31 });
  });

  it("sends every shark to its own corner while patrolling", () => {
    const patrol = { ...hunting({ x: 6, y: 5 }, "left"), wave: { mode: "patrol" as const, index: 0, ticksLeft: 9 } };
    expect(target(patrol, "hunter")).toEqual({ x: 1, y: -2 });
    expect(target(patrol, "ambusher")).toEqual({ x: 25, y: -2 });
    expect(target(patrol, "pincer")).toEqual({ x: 0, y: 31 });
    expect(target(patrol, "shy")).toEqual({ x: 26, y: 31 });
  });
});

describe("planning one tile ahead (SPEC §3.4)", () => {
  function plan(state: GameState, from: Tile, dir: Dir): Dir {
    const world = toWorld(state);
    return planExit(world, ctxFor(), world.sharks[0]!, from, dir);
  }

  it("picks the exit nearest the target and never the reverse", () => {
    const s = hunting({ x: 1, y: 5 }, "left");
    // Heading left into (6, 5): up, left and down are open; left is nearest the cat at (1, 5).
    expect(plan(s, { x: 6, y: 5 }, "left")).toBe("left");
    // Heading right into (6, 5), the way to the cat (left) is the reverse, so it is excluded.
    expect(plan(s, { x: 6, y: 5 }, "right")).not.toBe("left");
  });

  it("breaks ties up, then left, down, right", () => {
    // With the cat on (6, 5) itself, every exit is one tile from the target.
    const s = hunting({ x: 6, y: 5 }, "left");
    expect(plan(s, { x: 6, y: 5 }, "left")).toBe("up");
    expect(plan(s, { x: 6, y: 5 }, "down")).toBe("left");
    expect(plan(s, { x: 6, y: 5 }, "up")).toBe("up");
  });

  it("picks at random with the seeded PRNG while dazed, and only from the candidates", () => {
    const seen = new Set<Dir>();
    for (let seed = 0; seed < 40; seed++) {
      const s = withShark({ ...hunting({ x: 1, y: 5 }, "left"), rng: seed }, "hunter", { dazed: true });
      const world = toWorld(s);
      const choice = planExit(world, ctxFor(), world.sharks[0]!, { x: 6, y: 5 }, "left");
      expect(["up", "left", "down"]).toContain(choice);
      expect(world.rng).not.toBe(s.rng);
      seen.add(choice);
    }
    expect(seen.size).toBe(3);
  });

  it("plans Gnash's first exit from its start, then takes it exactly at that tile's centre", () => {
    const s = playing(FIXTURE_MAZE);
    // From (13, 10) heading left into (12, 10): up (12, 9) is nearer the top-left corner than (11, 10).
    expect(shark(s.state, "hunter").planned).toBe("up");
    const quiet = { ...s, state: parkSharks(s.state, ["hunter"]) };
    const r = runUntil(quiet, (st) => shark(st, "hunter").dir === "up", 30);
    const gnash = shark(r.state, "hunter");
    expect(gnash.pos.x).toBe(tileCentre({ x: 12, y: 10 }).x);
    expect(gnash.pos.y).toBeLessThan(tileCentre({ x: 12, y: 10 }).y);
  });
});

describe("forced reversals (SPEC §3.4)", () => {
  /** A long corridor (row 1) with Gnash on it, and the cat out of the way on row 3. */
  const LONG = boardFixture([
    "##############",
    "#            #",
    "# ########## #",
    "#Co          #",
    "##############",
  ]);

  function corridor(): ReturnType<typeof playing> {
    const s = playing(LONG);
    const state = withShark(parkSharks(s.state, ["hunter"]), "hunter", {
      pos: { x: tileCentre({ x: 10, y: 1 }).x - 100, y: tileCentre({ x: 10, y: 1 }).y },
      dir: "left",
      planned: "left",
    });
    return { ...s, state: { ...state, wave: { mode: "patrol", index: 0, ticksLeft: 1 } } };
  }

  it("flicks for 15 ticks after a wave change, then reverses", () => {
    const r = run(corridor(), 16);
    expect(eventsOf(r.events, "waveChanged")).toEqual([{ type: "waveChanged", mode: "hunt" }]);
    const first = shark(r.states[0]!, "hunter");
    expect(first.reverse).toBe(true);
    expect(first.flick).toBe(15);
    for (let i = 1; i < 15; i++) expect(shark(r.states[i]!, "hunter").dir).toBe("left");
    const last = shark(r.states[15]!, "hunter");
    expect(last.dir).toBe("right");
    expect(last.reverse).toBe(false);
  });

  it("reverses every active shark the tick catnip is eaten", () => {
    const s = corridor();
    const start = { ...s, state: withCat({ ...s.state, wave: { mode: "patrol", index: 0, ticksLeft: 999 } }, { dir: "right" }) };
    const r = runUntil(start, (_, ev) => ev.some((e) => e.type === "catnipEaten"), 30);
    const gnash = shark(r.state, "hunter");
    expect(gnash.dir).toBe("right");
    expect(gnash.dazed).toBe(true);
    expect(shark(r.states[r.states.length - 2]!, "hunter").dir).toBe("left");
  });
});

describe("speeds (SPEC §3.1, §3.11)", () => {
  function percent(patch: Parameters<typeof withShark>[2], extra: Partial<GameState> = {}, level = 1): number {
    const s = { ...withShark(createGame({ seed: 1, maze }), "hunter", patch), ...extra };
    const world = toWorld(s);
    return sharkPercent(world, ctxFor(level), world.sharks[0]!);
  }

  it("uses the level's shark, dazed, tunnel and returning speeds", () => {
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left" })).toBe(82);
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left", dazed: true })).toBe(50);
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left", blind: true })).toBe(50);
    expect(percent({ tile: { x: 2, y: 12 }, dir: "left" })).toBe(48);
    expect(percent({ tile: { x: 2, y: 12 }, dir: "left", status: "returning" })).toBe(150);
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left" }, {}, 13)).toBe(97);
  });

  it("speeds Gnash up in a frenzy, but not while dazed", () => {
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left" }, { frenzy: 1 })).toBe(90);
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left" }, { frenzy: 2 })).toBe(95);
    expect(percent({ tile: { x: 6, y: 5 }, dir: "left", dazed: true }, { frenzy: 2 })).toBe(50);
  });

  it("lets currents push active sharks but not returning ones", () => {
    // FIXTURE row 1 flows right over columns 2..5.
    expect(percent({ tile: { x: 3, y: 1 }, dir: "right" })).toBe(103);
    expect(percent({ tile: { x: 3, y: 1 }, dir: "left" })).toBe(62);
    expect(percent({ tile: { x: 3, y: 1 }, dir: "left", status: "returning" })).toBe(150);
  });

  it("walks out of the den at 50%", () => {
    expect(percent({ status: "leaving" })).toBe(50);
  });
});

describe("eaten sharks go home and come back (SPEC §3.6, §3.8)", () => {
  it("returns to the centre slot, waits 60 ticks, then leaves through the door", () => {
    const s = playing(FIXTURE_MAZE);
    const spot = { x: 6, y: 5 };
    const state = withCat(
      withShark(parkSharks(s.state, ["hunter"]), "hunter", { tile: spot, dir: "left", planned: "left", dazed: true }),
      { tile: spot, dir: "left" },
    );
    const start = { ...s, state: { ...state, daze: { ticksLeft: 300, chain: 0 } } };

    const eaten = run(start, 1);
    expect(eventsOf(eaten.events, "sharkEaten")).toHaveLength(1);
    expect(shark(eaten.state, "hunter").status).toBe("returning");

    const home = runUntil({ ...s, state: eaten.state }, (_, ev) => ev.some((e) => e.type === "sharkHome"), 600);
    expect(home.ticks).toBeLessThan(600);
    const back = shark(home.state, "hunter");
    expect(back.status).toBe("den");
    expect(back.revive).toBe(60);
    expect(back.dazed).toBe(false);
    expect(back.pos).toEqual(tileCentre(s.maze.denSlots[0]));
    // Every tile on the way was water a returning shark may use.
    for (const st of home.states) {
      const t = tileOf(shark(st, "hunter").pos);
      expect(["path", "door", "den"]).toContain(s.maze.cells[t.y * 27 + t.x]);
    }

    const out = runUntil({ ...s, state: home.state }, (_, ev) => ev.some((e) => e.type === "sharkReleased"), 400);
    expect(shark(out.states[59]!, "hunter").status).toBe("leaving");
    const gnash = shark(out.state, "hunter");
    expect(gnash.status).toBe("active");
    expect(gnash.grace).toBe(30);
    expect(gnash.dir).toBe("left");
    expect(gnash.pos).toEqual(tileCentre(s.maze.doorstep));
  });

  it("swims home at 150% even through a tunnel", () => {
    const s = playing(FIXTURE_MAZE);
    const state = withShark(parkSharks(s.state, ["hunter"]), "hunter", {
      tile: { x: 3, y: 12 },
      dir: "left",
      planned: "left",
      status: "returning",
    });
    const r = run({ ...s, state: withCat(state, { tile: { x: 13, y: 23 } }) }, 1);
    expect(tileCentre({ x: 3, y: 12 }).x - shark(r.state, "hunter").pos.x).toBe(96);
  });
});
