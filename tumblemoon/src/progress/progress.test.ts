import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Mode, RunStats } from "../engine/types.ts";
import { PELTS } from "../render/inks.ts";
import { PAGES } from "./goals.ts";
import { progress as rules } from "./index.ts";
import type { Progress } from "./types.ts";

const stats = (patch: Partial<RunStats> = {}): RunStats => ({
  metres: 0, fireflies: 0, smooth: 0, bestStreak: 0, moonstruck: 0, clouds: 0, leaps: 0, splashes: 0, lands: 1,
  topSpeed: 0, longestAir: 0, dew: 0, thuds: 0, seconds: 0, ...patch,
});
const finish = (p: Progress, patch: Partial<RunStats> = {}, more: { mode?: Mode; score?: number; date?: string; inputLog?: number[] } = {}) =>
  rules.finishRun(p, { mode: "roll", score: 100, multiplier: rules.multiplier(p), date: "2026-01-02", inputLog: [3, 9], stats: stats(patch), ...more });
/** Enough of everything to meet any goal. */
const lots = stats({ metres: 1e6, fireflies: 1e4, smooth: 1e4, bestStreak: 1e3, moonstruck: 100, clouds: 100, leaps: 100, lands: 100 });
const doneUpTo = (page: number) => PAGES.slice(0, page).flatMap((d) => d.goals.map((g) => g.id));

describe("pages", () => {
  it("has four pages of three goals with unique ids", () => {
    expect(PAGES.map((p) => p.goals.length)).toEqual([3, 3, 3, 3]);
    expect(new Set(doneUpTo(4)).size).toBe(12);
  });

  it("opens one page at a time and unlocks inks in order", () => {
    let p = rules.fresh();
    for (let i = 0; i < 4; i++) {
      expect(rules.multiplier(p)).toBe(i + 1);
      expect(rules.pages(p).map((v) => v.state)).toEqual([0, 1, 2, 3].map((j) => (j < i ? "done" : j === i ? "open" : "locked")));
      const { progress, summary } = finish(p, lots);
      expect(summary.finished.map((g) => g.id)).toEqual(PAGES[i]!.goals.map((g) => g.id));
      expect(summary.pageFinished).toBe(true);
      expect(summary.unlocked).toBe(PAGES[i]!.unlocks);
      expect(summary.multiplier).toBe(i + 1);
      p = progress;
    }
    expect(rules.multiplier(p)).toBe(5);
    expect(finish(p, lots).summary).toMatchObject({ finished: [], pageFinished: false, unlocked: null });
  });

  it("knows which page unlocks each ink", () => {
    expect(PELTS.map((x) => [x.id, rules.unlockPage(x.id)])).toEqual(
      expect.arrayContaining([["persimmon", null], ["moss", 1], ["rainwater", 2], ["bone", 3]]));
    const p = { ...rules.fresh(), done: doneUpTo(1) };
    expect(PELTS.filter((x) => rules.isUnlocked(p, x.id)).map((x) => x.id).sort()).toEqual(["moss", "persimmon"]);
  });

  it("counts earlier runs toward totals, but not toward one-run goals", () => {
    let p = finish(rules.fresh(), { metres: 2600, smooth: 2 }).progress;
    expect(rules.pages(p)[0]!.goals.find((g) => g.stat === "metres")).toMatchObject({ done: false, progress: 2600 });
    const next = finish(p, { metres: 2600, smooth: 2 });
    p = next.progress;
    expect(next.summary.finished.map((g) => g.stat)).toEqual(["metres"]);
    expect(rules.pages(p)[0]!.goals.find((g) => g.stat === "smooth")).toMatchObject({ done: false, progress: 0 });
  });
});

describe("finishRun", () => {
  it("does not mutate its input", () => {
    const p = finish(rules.fresh(), { metres: 10 }, { mode: "tonight" }).progress;
    const freeze = <T>(o: T): T => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
    const log = [1, 2];
    const before = JSON.stringify(freeze(p));
    const { progress } = finish(p, lots, { mode: "tonight", score: 999, inputLog: log });
    expect(JSON.stringify(p)).toBe(before);
    expect(progress.tonight!.ghost).not.toBe(log);
  });

  it("changes nothing for a stroll", () => {
    const p = rules.fresh();
    const { progress, summary } = finish(p, lots, { mode: "stroll" });
    expect(progress).toBe(p);
    expect(summary.finished).toEqual([]);
  });

  it("sets best and bestMetres from Roll only", () => {
    const first = finish(rules.fresh(), { metres: 500 }, { score: 700 });
    expect(first.summary).toMatchObject({ best: 700, isBest: true });
    const lower = finish(first.progress, { metres: 400 }, { score: 600 });
    expect(lower.summary).toMatchObject({ best: 700, isBest: false });
    const tonight = finish(lower.progress, { metres: 9000 }, { mode: "tonight", score: 5000 });
    expect(tonight.progress).toMatchObject({ best: 700, bestMetres: 500, runs: 3 });
    expect(tonight.progress.totals.metres).toBe(9900);
  });

  it("keeps tonight's best and its ghost until beaten or the date changes", () => {
    const tonight = (p: Progress, score: number, date: string, inputLog: number[]) => finish(p, {}, { mode: "tonight", score, date, inputLog });
    const a = tonight(rules.fresh(), 300, "2026-01-02", [1]);
    expect(a.summary).toMatchObject({ best: 300, isBest: true });
    const b = tonight(a.progress, 200, "2026-01-02", [2]);
    expect(b.progress.tonight).toEqual({ date: "2026-01-02", best: 300, ghost: [1] });
    expect(b.summary).toMatchObject({ best: 300, isBest: false });
    expect(tonight(b.progress, 400, "2026-01-02", [3]).progress.tonight!.ghost).toEqual([3]);
    expect(tonight(b.progress, 50, "2026-01-03", [4]).progress.tonight).toEqual({ date: "2026-01-03", best: 50, ghost: [4] });
  });

  it("drops an unstorable ghost but keeps the score", () => {
    const long = Array.from({ length: 20_001 }, (_, i) => i);
    expect(finish(rules.fresh(), {}, { mode: "tonight", score: 9, inputLog: long }).progress.tonight).toMatchObject({ best: 9, ghost: [] });
  });

  it("is taught after three smooth landings in one run, and stays so", () => {
    expect(finish(rules.fresh(), { smooth: 2 }).progress.taught).toBe(false);
    const p = finish(rules.fresh(), { smooth: 3 }).progress;
    expect(p.taught).toBe(true);
    expect(finish(p).progress.taught).toBe(true);
  });
});

describe("parse", () => {
  it("round trips real progress through JSON", () => {
    let p = finish(rules.fresh(), lots).progress;
    p = finish({ ...p, pelt: "moss" }, { metres: 3 }, { mode: "tonight" }).progress;
    expect(rules.parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it("carries goals over from the first version, but not records set under a slower dawn", () => {
    const old = { version: 1, done: ["fireflies-60", "smooth-3", "metres-5000", "lands-6"], totals: { metres: 9000 }, best: 9999, bestMetres: 4000, runs: 8, pelt: "moss", taught: true, tonight: { date: "2026-01-02", best: 5000, ghost: [3, 9] } };
    expect(rules.parse(old)).toEqual({ ...rules.fresh(), done: ["fireflies-40", "smooth-3", "metres-5000", "lands-4"], totals: { metres: 9000 }, runs: 8, pelt: "moss", taught: true });
  });

  it("keeps records from the second version, but not a ghost that would now roll differently", () => {
    const p = rules.parse({ version: 2, best: 900, bestMetres: 300, tonight: { date: "2026-01-02", best: 700, ghost: [3, 9] } });
    expect(p).toMatchObject({ version: 3, best: 900, bestMetres: 300, tonight: null });
  });

  it.each([null, undefined, 1, "x", [], [1], {}, { version: 4, best: 5 }])("gives fresh for %o", (value) => {
    expect(rules.parse(value)).toEqual(rules.fresh());
  });

  it("repairs bad fields", () => {
    const p = rules.parse({
      version: 3, done: ["nope", 4, "streak-15", "smooth-3", "smooth-3"], totals: { metres: -5, smooth: NaN, dew: "9", fireflies: 7, junk: 1 },
      best: NaN, bestMetres: -1, runs: Infinity, pelt: "bone", taught: "yes", tonight: { date: 3, best: 1, ghost: [] },
    });
    expect(p).toEqual({ ...rules.fresh(), done: ["smooth-3"], totals: { fireflies: 7 } });
  });

  it.each([[[3, 2]], [[2, 2]], [[-1]], [[1.5]], [["1"]], [Array.from({ length: 20_001 }, (_, i) => i)], [null]])(
    "drops a bad ghost but keeps tonight's score (%#)", (ghost) => {
      const p = rules.parse({ version: 3, tonight: { date: "2026-01-02", best: 12, ghost } });
      expect(p.tonight).toEqual({ date: "2026-01-02", best: 12, ghost: [] });
    });

  it("survives anything", () => {
    const shaped = fc.record({ version: fc.constantFrom(1, 2, 3), done: fc.anything(), totals: fc.anything(), best: fc.anything(), pelt: fc.anything(), tonight: fc.anything(), runs: fc.anything() }, { requiredKeys: ["version"] });
    fc.assert(fc.property(fc.oneof(fc.anything(), shaped), (value) => {
      const p = rules.parse(value);
      expect(rules.isUnlocked(p, p.pelt)).toBe(true);
      expect(rules.parse(p)).toEqual(p);
      rules.pages(p);
      finish(p, { metres: 1 }, { mode: "tonight" });
    }), { numRuns: 200 });
  });
});
