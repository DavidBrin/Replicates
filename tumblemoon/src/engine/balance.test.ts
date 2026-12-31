import { describe, expect, it } from "vitest";
import { autopilot, createCoach, SPOKEN_LEAD } from "./autopilot.ts";
import { createRng } from "./prng.ts";
import { createRun, step } from "./step.ts";
import { TUNING as T } from "./tuning.ts";
import type { RunState } from "./types.ts";

type Player = (s: RunState) => boolean;
/** The bot of scripts/simulate.ts, slowed down and made to slip. */
const delayed = (ticks: number, slip: number, seed: number): Player => {
  const queue: boolean[] = []; const rng = createRng(seed); let forced = 0, value = false;
  return (s) => {
    queue.push(autopilot(s));
    let v = queue.length > ticks ? queue.shift()! : false;
    if (forced > 0) { forced--; v = value; } else if (rng.chance(slip)) { forced = 45; value = !v; }
    return v;
  };
};

describe("balance", () => {
  it("rewards skill, and no run outlasts dawn, not even a perfect one", () => {
    const mean = (make: (i: number) => Player) => {
      let metres = 0;
      for (let i = 0; i < 6; i++) {
        const s = createRun({ mode: "roll", seed: 1000 + i }); const player = make(i);
        while (s.phase === "rolling" && s.tick < 120 * 200) step(s, player(s), []);
        expect(s.phase).toBe("asleep");
        metres += s.stats.metres;
      }
      return metres / 6;
    };
    const never = mean(() => () => false);
    const novice = mean((i) => delayed(34, 0.012, i));
    const good = mean((i) => delayed(10, 0.002, i));
    mean(() => autopilot);
    expect(novice).toBeGreaterThan(never);
    expect(good).toBeGreaterThan(novice);
  });

  /** Holds from `from` to `to` ticks after `start` and never again. True if that clears the water. */
  const clears = (start: RunState, from: number, to: number): boolean => {
    const s: RunState = { ...start, mode: "roll", taken: new Set(start.taken), stats: { ...start.stats } };
    const { waterX1 } = s.terrain.landAt(s.x); let t = 0;
    while (s.x < waterX1 && s.phase === "rolling" && !s.inWater && t < 3000) { s.dawnX = -1e9; step(s, t >= from && t < to, []); t++; }
    return s.phase === "rolling" && !s.inWater && s.x >= waterX1;
  };
  /** Is there a fifth of a second in which letting go works, for some moment of pressing? */
  const possible = (s: RunState): boolean => {
    for (let from = 0; from <= 72; from += 12) {
      let run = 0;
      for (let to = from; to < from + 280; to += 8) { run = clears(s, from, to) ? run + 1 : 0; if (run >= 4) return true; }
    }
    return false;
  };

  it("lets anyone clear the water, even from a standstill at the top of the slide", () => {
    for (let index = 0; index < 9; index++) {
      const s = createRun({ mode: "roll", seed: 40 + index }); const { slideX } = s.terrain.land(index);
      Object.assign(s, { x: slideX, prevX: slideX, y: s.terrain.height(slideX), vx: T.crawlSpeed, vy: 0, landIndex: index });
      expect(possible(s), `land ${index}`).toBe(true);
    }
  });

  it("lets anyone clear the water however they come to the slide", { timeout: 30_000 }, () => {
    const styles: ((i: number) => Player)[] = [() => () => true, () => (s) => s.tick % 60 < 30, (i) => delayed(34, 0.012, i), (i) => delayed(10, 0.002, i), () => autopilot];
    styles.forEach((style, k) => {
      for (let i = 0; i < 2; i++) {
        const s = createRun({ mode: "stroll", seed: 700 + k * 10 + i }); const player = style(i); let next = 0;
        while (s.landIndex < 5 && s.tick < 120 * 300) {
          step(s, player(s), []);
          const land = s.terrain.landAt(s.x);
          if (land.index >= next && s.x >= land.slideX) { next = land.index + 1; expect(possible(s), `style ${k} seed ${i} land ${land.index}`).toBe(true); }
        }
        expect(next).toBeGreaterThan(3);
      }
    });
  });

  it("gets a newcomer who follows the coach over the first water", () => {
    let over = 0;
    for (let seed = 0; seed < 20; seed++) {
      const s = createRun({ mode: "roll", seed }); const coach = createCoach(SPOKEN_LEAD); const heard: boolean[] = [];
      while (s.phase === "rolling" && s.landIndex === 0) { heard.push(coach(s)); step(s, heard.length > 24 ? heard.shift()! : false, []); }
      if (s.landIndex > 0 && s.stats.splashes === 0) over++;
    }
    expect(over).toBeGreaterThanOrEqual(19);
  });

  it("never has the coach say hold at the end of a ramp", () => {
    let checked = 0;
    for (let seed = 0; seed < 12; seed++) for (const lead of [0, SPOKEN_LEAD]) {
      const s = createRun({ mode: "stroll", seed }); const coach = createCoach(lead);
      while (s.landIndex < 6 && s.tick < 120 * 200) {
        const word = coach(s); const { lipX } = s.terrain.landAt(s.x);
        if (s.grounded && s.x > lipX - 110 && s.x < lipX) { checked++; expect(word, `seed ${seed} at ${s.x - lipX}`).toBe(false); }
        step(s, word, []);
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});
