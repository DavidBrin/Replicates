/**
 * Test fixtures shared across slices: a full-size maze that passes every
 * SPEC §3.9 rule, for engine, render and shell tests that need a realistic
 * board before (and independently of) the content mazes.
 *
 * This is the one engine path other layers may import, and only from test
 * files and the dev gallery: `@/engine/testing/fixtures`.
 */
import type { MazeDef } from "../types";

/** 257 crumbs, one tunnel row (12), a current run in row 1. Not a shipped maze. */
export const FIXTURE_MAZE: MazeDef = {
  id: "fixture",
  name: "TEST REEF",
  zone: "shallows",
  rows: [
    "###########################",
    "#.>>>>.......#.......<<<<.#",
    "#.####.#####.#.#####.####.#",
    "#o####.#####.#.#####.####o#",
    "#.####.#####.#.#####.####.#",
    "#.........................#",
    "#.####.##.#######.##.####.#",
    "#.####.##.#######.##.####.#",
    "#......##....#....##......#",
    "###### #####.#.##### ######",
    "###### ##    H    ## ######",
    "###### ## ###-### ## ######",
    "tttttt    #2D1D3#    tttttt",
    "###### ## #DDDDD# ## ######",
    "###### ## ####### ## ######",
    "###### ##    B    ## ######",
    "###### ## ####### ## ######",
    "#............#............#",
    "#.####.##.##.#.##.##.####.#",
    "#o####.##.##.#.##.##.####o#",
    "#......##.........##......#",
    "#.####.##.#######.##.####.#",
    "#.####.##.#######.##.####.#",
    "#......##....C....##......#",
    "#.####.##.##.#.##.##.####.#",
    "#.####.##.##.#.##.##.####.#",
    "#......##....#....##......#",
    "#.####.##.#######.##.####.#",
    "#.........................#",
    "###########################",
  ],
};
