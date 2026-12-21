// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FIXTURE_MAZE } from "./testing/fixtures";
import { eventsOf, noFood, parkSharks, playing, run, runUntil, shark, withShark, type Scenario } from "./testing/scenario";
import type { GameState, ReleaseState } from "./types";

/** FIXTURE level 1 with the cat swimming left from her start into a row of crumbs, Gnash parked. */
function crumbRun(patch: (s: GameState) => GameState = (s) => s): Scenario {
  const s = playing(FIXTURE_MAZE);
  const state = parkSharks(s.state, ["ambusher", "pincer", "shy"]);
  return { ...s, state: patch(state) };
}

function withRelease(state: GameState, release: Partial<ReleaseState>): GameState {
  return { ...state, release: { ...state.release, ...release } };
}

const ateCrumb = (_: GameState, ev: readonly { type: string }[]) => ev.some((e) => e.type === "crumbEaten");

describe("personal counters (SPEC §3.8)", () => {
  it("starts Gnash outside and the others in their slots", () => {
    const s = playing(FIXTURE_MAZE);
    expect(shark(s.state, "hunter").status).toBe("active");
    expect(shark(s.state, "hunter").pos).toEqual({ x: 13 * 480 + 240, y: 10 * 480 + 240 });
    expect(s.state.sharks.slice(1).map((x) => x.status)).toEqual(["den", "den", "den"]);
    expect(shark(s.state, "ambusher").pos).toEqual({ x: 13 * 480 + 240, y: 12 * 480 + 240 });
  });

  it("releases a shark with a limit of 0 on the first playing tick", () => {
    const r = run(crumbRun(), 1);
    expect(shark(r.state, "ambusher").status).toBe("leaving");
    expect(shark(r.state, "pincer").status).toBe("den");
  });

  it("counts a crumb only for the next waiting shark, and releases it at its limit", () => {
    const start = crumbRun((st) =>
      withShark(withShark(st, "ambusher", { status: "active", tile: { x: 1, y: 28 } }), "pincer", { dotCounter: 14 }),
    );
    const r = runUntil(start, ateCrumb, 40);
    expect(shark(r.state, "pincer").status).toBe("leaving");
    expect(shark(r.state, "pincer").dotCounter).toBe(15);
    expect(shark(r.state, "shy").dotCounter).toBe(0);
  });

  it("walks a released shark to the doorstep and sets it loose, harmless for 30 ticks", () => {
    const r = runUntil(crumbRun(), (_, ev) => ev.some((e) => e.type === "sharkReleased"), 300);
    expect(eventsOf(r.events, "sharkReleased")).toEqual([{ type: "sharkReleased", kind: "ambusher" }]);
    const mallet = shark(r.state, "ambusher");
    expect(mallet.status).toBe("active");
    expect(mallet.grace).toBe(30);
    expect(mallet.dir).toBe("left");
    // Two tiles at 50% of 64 units a tick.
    expect(r.ticks).toBe(Math.ceil(960 / 32));
  });
});

describe("the global counter after a death (SPEC §3.8)", () => {
  it("releases Mallet at 5, Jag at 12 and Nub at 24 crumbs, then hands back to the personal counters", () => {
    let s = crumbRun((st) => withRelease(st, { useGlobal: true, globalCount: 4 }));
    let r = runUntil(s, ateCrumb, 40);
    expect(shark(r.state, "ambusher").status).toBe("leaving");
    expect(shark(r.state, "pincer").status).toBe("den");

    s = { ...s, state: withRelease(r.state, { globalCount: 11 }) };
    r = runUntil(s, ateCrumb, 40);
    expect(shark(r.state, "pincer").status).toBe("leaving");
    expect(shark(r.state, "shy").status).toBe("den");
    expect(r.state.release.useGlobal).toBe(true);

    s = { ...s, state: withRelease(r.state, { globalCount: 23 }) };
    r = runUntil(s, ateCrumb, 40);
    expect(shark(r.state, "shy").status).toBe("leaving");
    expect(r.state.release.useGlobal).toBe(false);
  });

  it("ignores the personal counters while it runs", () => {
    const s = crumbRun((st) => withRelease(withShark(st, "ambusher", { dotCounter: 99 }), { useGlobal: true, globalCount: 0 }));
    const r = runUntil(s, ateCrumb, 40);
    expect(r.state.release.globalCount).toBe(1);
    expect(shark(r.state, "ambusher").status).toBe("den");
    expect(shark(r.state, "ambusher").dotCounter).toBe(99);
  });

  it("holds every release for 90 ticks after a respawn", () => {
    const s = crumbRun((st) => noFood(withRelease(st, { useGlobal: true, globalCount: 30, holdTicks: 90 })));
    const r = run(s, 91);
    expect(shark(r.states[89]!, "ambusher").status).toBe("den");
    expect(shark(r.states[90]!, "ambusher").status).toBe("leaving");
  });
});

describe("the idle release (SPEC §3.8)", () => {
  it("lets the next waiting shark out after 240 ticks without a crumb, then starts counting again", () => {
    const s = crumbRun((st) => noFood(withShark(st, "ambusher", { status: "active", tile: { x: 1, y: 28 } })));
    const r = run(s, 240);
    expect(shark(r.states[238]!, "pincer").status).toBe("den");
    expect(shark(r.states[239]!, "pincer").status).toBe("leaving");
    expect(r.state.release.idleTicks).toBe(0);
    expect(shark(r.state, "shy").status).toBe("den");
  });

  it("uses 180 ticks from level 5, and works under the global counter too", () => {
    const base = playing(FIXTURE_MAZE, { level: 5 });
    const state = noFood(withRelease(parkSharks(base.state, ["ambusher", "pincer", "shy"]), { useGlobal: true }));
    const r = run({ ...base, state }, 180);
    expect(shark(r.states[178]!, "ambusher").status).toBe("den");
    expect(shark(r.states[179]!, "ambusher").status).toBe("leaving");
  });
});
