import type { PeltId } from "../render/inks.ts";
import type { Goal } from "./types.ts";

export interface PageDef { goals: readonly Goal[]; unlocks: PeltId | null }

const run = (id: string, stat: Goal["stat"], target: number, text: string): Goal => ({ id, scope: "run", stat, target, text });
const total = (id: string, stat: Goal["stat"], target: number, text: string): Goal => ({ id, scope: "total", stat, target, text });

// Targets come from the simulated players in scripts/simulate.ts, one tier of player per page.
// Ids are saved on the player's machine: never reuse one for a different goal.
export const PAGES: readonly PageDef[] = [
  { unlocks: "moss", goals: [
    run("fireflies-40", "fireflies", 40, "Catch 40 fireflies in one run"),
    run("smooth-3", "smooth", 3, "Make 3 smooth landings in one run"),
    total("metres-5000", "metres", 5000, "Roll 5,000 m in total"),
  ] },
  { unlocks: "rainwater", goals: [
    run("moonstruck-1", "moonstruck", 1, "Go moonstruck: 3 smooth landings in a row"),
    run("leap-1", "leaps", 1, "Leap clear over the water"),
    run("lands-4", "lands", 4, "Reach the fourth land in one run"),
  ] },
  { unlocks: "bone", goals: [
    run("streak-8", "bestStreak", 8, "Make 8 smooth landings in a row"),
    run("fireflies-130", "fireflies", 130, "Catch 130 fireflies in one run"),
    run("leaps-5", "leaps", 5, "Leap the water 5 times in one run"),
  ] },
  { unlocks: null, goals: [
    run("streak-15", "bestStreak", 15, "Make 15 smooth landings in a row"),
    run("lands-9", "lands", 9, "Reach the ninth land in one run"),
    run("clouds-12", "clouds", 12, "Rise above the clouds 12 times in one run"),
  ] },
];

/** Goals from the first, longer game, and the easier ones that took their place. Whoever met the old one keeps the new. */
export const REPLACED: Readonly<Record<string, string>> = {
  "fireflies-60": "fireflies-40", "lands-6": "lands-4", "fireflies-250": "fireflies-130", "leaps-7": "leaps-5", "lands-14": "lands-9", "clouds-3": "clouds-12",
};
