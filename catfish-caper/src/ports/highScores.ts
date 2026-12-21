/**
 * The local high-score table (SPEC §7.8): ten rows, kept in this browser
 * only. There is no server and no global board — see DECISIONS D9.
 */

export interface HighScoreEntry {
  readonly name: string;
  readonly score: number;
  /** The level the run ended on. */
  readonly level: number;
  /** ISO date (YYYY-MM-DD) the score was set. */
  readonly date: string;
}

export const HIGH_SCORE_ROWS = 10;

/**
 * The table a fresh install shows, so the board is never empty and the first
 * target is reachable. Scores step down evenly; the names are the cast.
 */
export const DEFAULT_HIGH_SCORES: readonly HighScoreEntry[] = [
  { name: "NORI", score: 20000, level: 6, date: "2026-12-18" },
  { name: "BRINE", score: 15000, level: 5, date: "2026-12-18" },
  { name: "PEARL", score: 12000, level: 4, date: "2026-12-18" },
  { name: "KELP", score: 10000, level: 4, date: "2026-12-18" },
  { name: "SKIPR", score: 8000, level: 3, date: "2026-12-18" },
  { name: "COVE", score: 6000, level: 3, date: "2026-12-18" },
  { name: "TIDE", score: 5000, level: 2, date: "2026-12-18" },
  { name: "REEF", score: 4000, level: 2, date: "2026-12-18" },
  { name: "SHOAL", score: 3000, level: 1, date: "2026-12-18" },
  { name: "MINNO", score: 2000, level: 1, date: "2026-12-18" },
];

export interface HighScorePort {
  /** Highest first, at most HIGH_SCORE_ROWS. */
  read(): HighScoreEntry[];
  /** True if `score` would enter the table. */
  qualifies(score: number): boolean;
  /**
   * Inserts the entry (ties go below existing equal scores) and returns the
   * new table with the entry's 0-based rank, or rank -1 if it did not place.
   */
  record(entry: HighScoreEntry): { entries: HighScoreEntry[]; rank: number };
  reset(): void;
}
