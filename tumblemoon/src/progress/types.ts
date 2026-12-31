import type { Mode, RunStats } from "../engine/types.ts";
import type { PeltId } from "../render/inks.ts";

export type StatKey = keyof RunStats;
export interface Goal {
  id: string;
  /** Plain imperative, for example "Catch 20 fireflies in one run". */
  text: string;
  /** "run": reached within one run. "total": summed over all scoring runs. */
  scope: "run" | "total";
  stat: StatKey;
  target: number;
}
export interface GoalView extends Goal { done: boolean; progress: number }
export interface PageView { index: number; state: "done" | "open" | "locked"; goals: GoalView[]; unlocks: PeltId | null }

/** Everything that is remembered. Plain JSON. */
export interface Progress {
  version: 2;
  done: string[];
  totals: Partial<Record<StatKey, number>>;
  best: number;
  bestMetres: number;
  runs: number;
  pelt: PeltId;
  /** Set once a run has three smooth landings; the Auto coach then speaks only before water, until the first leap. */
  taught: boolean;
  tonight: { date: string; best: number; ghost: number[] } | null;
}
export interface RunSummary {
  mode: Mode; score: number; stats: RunStats; multiplier: number;
  best: number; isBest: boolean;
  /** Goals finished by this run, and whether that finished a page. */
  finished: Goal[]; pageFinished: boolean; unlocked: PeltId | null;
  date: string;
}
/**
 * `progress/index.ts` exports `progress: ProgressApi`. No runtime imports from other folders.
 * Roll and Tonight both count toward goals and totals. Only Roll sets `best` and `bestMetres`.
 * Tonight sets `tonight` (and its ghost) when the date is new or the score is beaten.
 * `summary.best` is the best in that mode, today's best for Tonight.
 */
export interface ProgressApi {
  fresh(): Progress;
  /** Validates unknown JSON; returns fresh() for anything malformed. */
  parse(value: unknown): Progress;
  pages(p: Progress): PageView[];
  multiplier(p: Progress): number;
  isUnlocked(p: Progress, pelt: PeltId): boolean;
  /** Which page (1-based) unlocks a pelt, or null if it is free from the start. */
  unlockPage(pelt: PeltId): number | null;
  /** Pure: returns the new progress and the summary. Stroll changes nothing. */
  finishRun(p: Progress, run: { mode: Mode; score: number; stats: RunStats; multiplier: number; date: string; inputLog: number[] }): { progress: Progress; summary: RunSummary };
}
