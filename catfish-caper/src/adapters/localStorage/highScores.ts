/**
 * The HighScores port over localStorage (SPEC §6: `catfish-caper:scores:v1`).
 *
 * The table is validated as a whole on every read: anything that is not a list
 * of well-formed entries falls back to `DEFAULT_HIGH_SCORES` (SPEC §6), so a
 * corrupt value shows the starter board instead of a broken one. The ranking
 * rules live in two pure functions the tests pin: ties go *below* existing
 * equal scores, and the table never holds more than `HIGH_SCORE_ROWS`.
 */
import {
  DEFAULT_HIGH_SCORES,
  HIGH_SCORE_ROWS,
  type HighScoreEntry,
  type HighScorePort,
} from "@/ports/highScores";
import { readJson, removeKey, writeJson } from "./store";

export const SCORES_KEY = "catfish-caper:scores:v1";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** SPEC §7.5: a name is at most 6 characters (the render contract's `NAME_MAX`). */
const NAME_MAX = 6;

function isEntry(value: unknown): value is HighScoreEntry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.name === "string" &&
    e.name.length <= NAME_MAX &&
    typeof e.score === "number" &&
    Number.isSafeInteger(e.score) &&
    e.score >= 0 &&
    typeof e.level === "number" &&
    Number.isSafeInteger(e.level) &&
    e.level >= 1 &&
    typeof e.date === "string" &&
    DATE.test(e.date)
  );
}

/** Any stored value to a valid table, highest first. Exported for the tests. */
export function sanitiseScores(raw: unknown): HighScoreEntry[] {
  if (!Array.isArray(raw) || raw.length > HIGH_SCORE_ROWS || !raw.every(isEntry)) {
    return DEFAULT_HIGH_SCORES.map((e) => ({ ...e }));
  }
  return raw
    .map((e: HighScoreEntry) => ({ name: e.name, score: e.score, level: e.level, date: e.date }))
    .sort((a, b) => b.score - a.score);
}

/** Where `score` would land in `entries` (below equal scores), or -1 off the bottom. */
export function rankFor(entries: readonly HighScoreEntry[], score: number): number {
  let index = 0;
  while (index < entries.length && (entries[index] as HighScoreEntry).score >= score) index++;
  return index < HIGH_SCORE_ROWS ? index : -1;
}

/** True if `score` would enter the table. A zero never does. */
export function qualifiesIn(entries: readonly HighScoreEntry[], score: number): boolean {
  return score > 0 && rankFor(entries, score) !== -1;
}

/** The table with `entry` placed, and its rank (-1 and the table unchanged if it misses). */
export function insertScore(
  entries: readonly HighScoreEntry[],
  entry: HighScoreEntry,
): { entries: HighScoreEntry[]; rank: number } {
  const rank = entry.score > 0 ? rankFor(entries, entry.score) : -1;
  if (rank === -1) return { entries: [...entries], rank };
  const next = [...entries.slice(0, rank), entry, ...entries.slice(rank)].slice(0, HIGH_SCORE_ROWS);
  return { entries: next, rank };
}

export function createLocalHighScores(): HighScorePort {
  const read = () => sanitiseScores(readJson(SCORES_KEY));
  return {
    read,
    qualifies: (score) => qualifiesIn(read(), score),
    record(entry) {
      const result = insertScore(read(), entry);
      if (result.rank !== -1) writeJson(SCORES_KEY, result.entries);
      return result;
    },
    reset: () => removeKey(SCORES_KEY),
  };
}
