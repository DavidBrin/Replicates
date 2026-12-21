/**
 * Game content (SPEC §3.9, §7): the four mazes and every line of text the
 * game shows. Content imports the engine's types only; the engine never
 * imports content (the runner hands it a parsed maze).
 */
import type { MazeDef, ZoneId } from "@/engine";

export { MAZES } from "./mazes";
export { STORY_PAGES, GUIDE_PAGES, ZONE_NAMES, LEVEL_CLEAR_LINES } from "./text";
export type { GuidePage } from "./text";

import { MAZES } from "./mazes";

/** Two levels per zone, cycling: 1–2 shallows, 3–4 kelp, 5–6 wreck, 7–8 trench, 9 shallows… */
export function mazeForLevel(level: number): MazeDef {
  const index = Math.floor((Math.max(1, Math.floor(level)) - 1) / 2) % MAZES.length;
  const maze = MAZES[index];
  if (!maze) throw new Error(`content: no maze for level ${level}`);
  return maze;
}

export function zoneForLevel(level: number): ZoneId {
  return mazeForLevel(level).zone;
}
