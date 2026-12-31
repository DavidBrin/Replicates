/** Plays many runs with different kinds of player and prints how far each gets. Run: node scripts/simulate.ts */
import { autopilot } from "../src/engine/autopilot.ts";
import { createRng } from "../src/engine/prng.ts";
import { createRun, scoreOf, step } from "../src/engine/step.ts";
import type { GameEvent, RunState } from "../src/engine/types.ts";

type Player = (s: RunState) => boolean;
const delayed = (ticks: number, slip: number, seed: number): Player => {
  const q: boolean[] = []; const rng = createRng(seed); let forced = 0, val = false;
  return (s) => { q.push(autopilot(s)); let v = q.length > ticks ? q.shift()! : false; if (forced > 0) { forced--; v = val; } else if (rng.chance(slip)) { forced = 45; val = !v; } return v; };
};
const slopeOnly = (ticks: number): Player => { const q: boolean[] = []; return (s) => { q.push(s.terrain.slope(s.x) > 0); return q.length > ticks ? q.shift()! : false; }; };
const players: Record<string, (i: number) => Player> = {
  never: () => () => false, always: () => () => true,
  masher: () => (s) => s.tick % 60 < 30,
  slopeOnly: () => slopeOnly(24),
  novice: (i) => delayed(34, 0.012, i), casual: (i) => delayed(20, 0.006, i), good: (i) => delayed(10, 0.002, i), perfect: () => autopilot,
};
const q = (a: number[], p: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)]!;
console.log("player     secs p10/p50/p90    metres  score lands  smooth soft thud moon leaps splash water% u/s  top air%  maxAir");
for (const [name, make] of Object.entries(players)) {
  const N = 40; const r: RunState[] = []; let soft = 0, air = 0, ticks = 0;
  for (let i = 0; i < N; i++) {
    const s = createRun({ mode: "roll", seed: 1000 + i }); const p = make(i); const ev: GameEvent[] = [];
    while (s.phase === "rolling" && s.tick < 120 * 600) { ev.length = 0; step(s, p(s), ev); ticks++; if (!s.grounded) air++; for (const e of ev) if (e.type === "land" && e.grade === "soft") soft++; }
    r.push(s);
  }
  const m = (f: (s: RunState) => number) => r.reduce((a, s) => a + f(s), 0) / N;
  const secs = r.map((s) => s.stats.seconds);
  console.log(name.padEnd(10), [q(secs, .1), q(secs, .5), q(secs, .9)].map((v) => v.toFixed(0).padStart(4)).join(" "), "   ",
    [m(s => s.stats.metres), m(scoreOf)].map(v => v.toFixed(0).padStart(6)).join(" "), m(s => s.stats.lands).toFixed(1).padStart(5), "  ",
    [m(s => s.stats.smooth), soft / N, m(s => s.stats.thuds), m(s => s.stats.moonstruck), m(s => s.stats.leaps), m(s => s.stats.splashes)].map(v => v.toFixed(1).padStart(5)).join(""),
    (100 * m(s => s.ending === "water" ? 1 : 0)).toFixed(0).padStart(5),
    m(s => s.x / s.stats.seconds).toFixed(0).padStart(5), m(s => s.stats.topSpeed).toFixed(0).padStart(5), (100 * air / ticks).toFixed(0).padStart(4), m(s => s.stats.longestAir).toFixed(1).padStart(5));
}

/** How often each goal of one run is met, to set the targets in src/progress/goals.ts. */
if (process.argv.includes("--goals")) {
  const { PAGES } = await import("../src/progress/goals.ts");
  for (const [i, page] of PAGES.entries()) for (const g of page.goals) {
    const share = Object.entries(players).slice(4).map(([name, make]) => {
      let met = 0, sum = 0; const N = 40;
      for (let k = 0; k < N; k++) { const s = createRun({ mode: "roll", seed: 1000 + k }); const p = make(k); while (s.phase === "rolling") step(s, p(s), []); sum += s.stats[g.stat]; if (s.stats[g.stat] >= g.target) met++; }
      return g.scope === "run" ? `${name} ${Math.round(100 * met / N)}%` : `${name} ${Math.ceil(g.target * N / sum)} runs`;
    });
    console.log(`page ${i + 1}  ${g.text.padEnd(46)} ${share.join("   ")}`);
  }
}
