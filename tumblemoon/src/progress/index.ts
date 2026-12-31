import type { RunStats } from "../engine/types.ts";
import type { PeltId } from "../render/inks.ts";
import { PAGES, REPLACED } from "./goals.ts";
import type { Goal, PageView, Progress, ProgressApi, RunSummary, StatKey } from "./types.ts";

/** Longest input log kept: far beyond any real run, small enough to store. */
const GHOST_CAP = 20_000;

// Records rather than lists, so a new stat or pelt cannot be forgotten here.
const STATS = Object.keys({
  metres: 0, fireflies: 0, smooth: 0, bestStreak: 0, moonstruck: 0, clouds: 0, leaps: 0, splashes: 0, lands: 0,
  topSpeed: 0, longestAir: 0, dew: 0, thuds: 0, seconds: 0,
} satisfies RunStats) as StatKey[];
const PELT_IDS = Object.keys({ persimmon: 0, moss: 0, rainwater: 0, bone: 0 } satisfies Record<PeltId, 0>) as PeltId[];

const fresh = (): Progress => ({
  version: 3, done: [], totals: {}, best: 0, bestMetres: 0, runs: 0, pelt: "persimmon", taught: false, tonight: null,
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

const pageDone = (done: readonly string[], index: number): boolean => PAGES[index]!.goals.every((g) => done.includes(g.id));
/** Index of the open page; PAGES.length once every page is finished. */
function openPage(done: readonly string[]): number {
  let i = 0;
  while (i < PAGES.length && pageDone(done, i)) i++;
  return i;
}

function unlockPage(pelt: PeltId): number | null {
  const i = PAGES.findIndex((page) => page.unlocks === pelt);
  return i < 0 ? null : i + 1;
}
function isUnlocked(p: Progress, pelt: PeltId): boolean {
  const page = unlockPage(pelt);
  return page === null || openPage(p.done) >= page;
}

/** Keeps only goals that could have been earned: known ids, none beyond the open page. */
function parseDone(value: unknown): string[] {
  const listed = new Set(Array.isArray(value) ? value.map((id: unknown) => (typeof id === "string" && Object.hasOwn(REPLACED, id) ? REPLACED[id] : id)) : []);
  const done: string[] = [];
  for (const page of PAGES) {
    const got = page.goals.filter((g) => listed.has(g.id));
    done.push(...got.map((g) => g.id));
    if (got.length < page.goals.length) break;
  }
  return done;
}

function parseGhost(value: unknown): number[] {
  if (!Array.isArray(value) || value.length > GHOST_CAP) return [];
  let last = -1;
  for (const tick of value) {
    if (!Number.isSafeInteger(tick) || (tick as number) <= last) return [];
    last = tick as number;
  }
  return [...(value as number[])];
}

function parseTonight(value: unknown): Progress["tonight"] {
  if (!isObject(value)) return null;
  const { date, best, ghost } = value;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (typeof best !== "number" || !Number.isFinite(best) || best < 0) return null;
  return { date, best, ghost: parseGhost(ghost) };
}

function parse(value: unknown): Progress {
  if (!isObject(value) || ![1, 2, 3].includes(value.version as number)) return fresh();
  const p = fresh();
  p.done = parseDone(value.done);
  if (isObject(value.totals)) {
    for (const key of STATS) {
      const n = count(value.totals[key]);
      if (n > 0) p.totals[key] = n;
    }
  }
  // Version 1 was played under a slower dawn and kinder water: its records could not be beaten now,
  // and neither older version's ghost would repeat its run under the rules of today.
  if (value.version !== 1) {
    p.best = count(value.best);
    p.bestMetres = count(value.bestMetres);
    if (value.version === 3) p.tonight = parseTonight(value.tonight);
  }
  p.runs = Math.floor(count(value.runs));
  const pelt = PELT_IDS.find((id) => id === value.pelt);
  if (pelt && isUnlocked(p, pelt)) p.pelt = pelt;
  p.taught = value.taught === true;
  return p;
}

function pages(p: Progress): PageView[] {
  const open = openPage(p.done);
  return PAGES.map((page, i) => ({
    index: i,
    state: i < open ? "done" : i === open ? "open" : "locked",
    unlocks: page.unlocks,
    goals: page.goals.map((g) => {
      const done = p.done.includes(g.id);
      // One-run goals keep no partial progress: the next run starts from nothing.
      const sofar = g.scope === "total" ? Math.min(g.target, p.totals[g.stat] ?? 0) : 0;
      return { ...g, done, progress: done ? g.target : sofar };
    }),
  }));
}

const multiplier = (p: Progress): number => 1 + openPage(p.done);

function finishRun(p: Progress, run: Parameters<ProgressApi["finishRun"]>[1]): { progress: Progress; summary: RunSummary } {
  const { mode, stats, date } = run;
  const score = count(run.score);
  const summary: RunSummary = {
    mode, score, stats: { ...stats }, multiplier: run.multiplier, date,
    best: p.best, isBest: false, finished: [], pageFinished: false, unlocked: null,
  };
  if (mode === "stroll") return { progress: p, summary };

  const totals = { ...p.totals };
  for (const key of STATS) {
    const sum = (totals[key] ?? 0) + count(stats[key]);
    if (sum > 0) totals[key] = sum;
  }

  // Only the page that was open when the run ended is judged, even if this run finishes it.
  const open = openPage(p.done);
  const met = (g: Goal) => count(g.scope === "run" ? stats[g.stat] : totals[g.stat]) >= g.target;
  const finished = (PAGES[open]?.goals ?? []).filter((g) => !p.done.includes(g.id) && met(g));
  const done = [...p.done, ...finished.map((g) => g.id)];

  summary.finished = finished.map((g) => ({ ...g }));
  summary.pageFinished = openPage(done) > open;
  summary.unlocked = summary.pageFinished ? PAGES[open]!.unlocks : null;

  let { best, bestMetres, tonight } = p;
  if (mode === "roll") {
    summary.isBest = score > best;
    best = Math.max(best, score);
    bestMetres = Math.max(bestMetres, count(stats.metres));
    summary.best = best;
  } else {
    const today = tonight?.date === date ? tonight : null;
    summary.isBest = score > (today?.best ?? 0);
    if (!today || summary.isBest) {
      // A log too long to store loses the ghost, never the score.
      tonight = { date, best: score, ghost: parseGhost(run.inputLog) };
    }
    summary.best = tonight!.best;
  }

  const progress: Progress = {
    ...p, done, totals, best, bestMetres, tonight,
    runs: p.runs + 1, taught: p.taught || stats.smooth >= 3,
  };
  return { progress, summary };
}

export const progress: ProgressApi = { fresh, parse, pages, multiplier, isUnlocked, unlockPage, finishRun };
