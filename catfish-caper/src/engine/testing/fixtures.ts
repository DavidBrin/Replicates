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

/**
 * A second full-size board for the engine's property, determinism and
 * winnability tests: an original pitch-3 lattice with the den ABOVE its door
 * (the Hunter starts below it), two tunnel rows (7 and 22), an up-current in
 * both outer columns and an outward current along the bottom row. 259 crumbs.
 * It passes every SPEC §3.9 rule (checked by hand against the list while the
 * validator is being written in another slice). Not a shipped maze.
 */
export const LATTICE_MAZE: MazeDef = {
  id: "lattice",
  name: "TEST LATTICE",
  zone: "trench",
  rows: [
    "###########################",
    "#.........................#",
    "#.#####.#####.#####.#####.#",
    "#.#####.#####.#####.#####.#",
    "#o...##.............##...o#",
    "####.########.########.####",
    "####.########.########.####",
    "t.........................t",
    "#.#####.#####.#####.#####.#",
    "#.#####.#####.#####.#####.#",
    "#.........   B   .........#",
    "#.######## ##### ########.#",
    "#.######## #DDD# ########.#",
    "#^...      #213#      ...^#",
    "#^######## #DDD# ########^#",
    "#^######## ##-## ########^#",
    "#.........   H   .........#",
    "#.#####.###########.#####.#",
    "#.#####.###########.#####.#",
    "#....##..         ..##....#",
    "####.#####.#####.#####.####",
    "####.#####.#####.#####.####",
    "t.........................t",
    "#.#####.###########.#####.#",
    "#.#####.###########.#####.#",
    "#o...##......C......##...o#",
    "#.##.#################.##.#",
    "#.##.#################.##.#",
    "#..<<<...............>>>..#",
    "###########################",
  ],
};

/** Every full-size test board, for tests that should hold on any maze. */
export const TEST_MAZES: readonly MazeDef[] = [FIXTURE_MAZE, LATTICE_MAZE];

/**
 * A stock corner for small rule fixtures: the den, its door, the Hunter's
 * start and the treasure spawn, on a little ring in the bottom-right of the
 * board where the Hunter can circle without bothering anyone. The six crumbs
 * on its bottom row are out of the cat's reach, so a fixture never clears its
 * level by accident and never starts in a frenzy.
 */
const STOCK_DEN: readonly string[] = [
  "#########",
  "#   H   #",
  "# ##-## #",
  "# #213# #",
  "# ##### #",
  "#B......#",
  "#########",
];

/**
 * A full 27×30 `MazeDef` built from a small drawing, for rule fixtures
 * (SPEC §11: "small ASCII fixtures through parseMaze"). `rows` is drawn at
 * the top-left and padded with wall; unless the drawing has its own door, the
 * stock den corner is added at the bottom-right. Must contain a `C`.
 */
export function boardFixture(rows: readonly string[], id = "board"): MazeDef {
  const width = 27;
  const height = 30;
  const grid = Array.from({ length: height }, (_, y) => (rows[y] ?? "").padEnd(width, "#").slice(0, width).split(""));
  if (!rows.some((r) => r.includes("-"))) {
    STOCK_DEN.forEach((line, dy) => {
      line.split("").forEach((ch, dx) => {
        const row = grid[height - STOCK_DEN.length + dy] as string[];
        row[width - line.length + dx] = ch;
      });
    });
  }
  return { id, name: "TEST BOARD", zone: "shallows", rows: grid.map((r) => r.join("")) };
}
