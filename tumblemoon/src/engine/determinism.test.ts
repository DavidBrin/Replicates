import { describe, expect, it } from "vitest";
import { createPlayback, createRecorder } from "../game/inputLog.ts";
import { autopilot } from "./autopilot.ts";
import { createRng } from "./prng.ts";
import { createRun, step } from "./step.ts";
import type { GameEvent, RunState } from "./types.ts";

const snapshot = (s: RunState) => structuredClone({ ...s, terrain: s.terrain.seed, taken: [...s.taken] });

function play(seed: number, input: (s: RunState) => boolean, meddle?: (s: RunState) => void) {
  const s = createRun({ mode: "roll", seed }); const events: GameEvent[] = [];
  for (let t = 0; t < 5000; t++) { meddle?.(s); step(s, input(s), events); }
  return { state: snapshot(s), events };
}
/** Plays well enough to see several lands, with the odd mistake. */
const clumsy = () => { const rng = createRng(9); return (s: RunState) => autopilot(s) !== rng.chance(0.02); };

describe("determinism", () => {
  it("gives the same run for the same seed and input, however the terrain is read", () => {
    const rng = createRng(5);
    const meddle = (s: RunState) => {
      const x = s.x + rng.range(-9000, 9000);
      s.terrain.height(x); s.terrain.slope(x); s.terrain.kindAt(x); s.terrain.landAt(x);
      if (s.tick === 0) s.terrain.land(12);
    };
    expect(play(77, clumsy(), meddle)).toEqual(play(77, clumsy()));
  });

  it("is reproduced exactly by replaying the input log", () => {
    const recorder = createRecorder(); const bot = clumsy();
    const live = play(123, (s) => { const hold = bot(s); recorder.note(s.tick, hold); return hold; });
    const replay = createPlayback(recorder.log);
    expect(recorder.log.length).toBeGreaterThan(10);
    expect(play(123, (s) => replay(s.tick))).toEqual(live);
  });
});
