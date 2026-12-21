import { describe, expect, it } from "vitest";

import { bfsDistances, cellAt, isCatWater, neighbour, parseMaze, tileIndex } from "./maze";
import { FIXTURE_MAZE } from "./testing/fixtures";
import type { MazeDef } from "./types";

const maze = parseMaze(FIXTURE_MAZE);

function withRow(def: MazeDef, y: number, row: string): MazeDef {
  return { ...def, rows: def.rows.map((r, i) => (i === y ? row : r)) };
}

describe("parseMaze (SPEC §3.9)", () => {
  it("reads the size, the start markers and the den", () => {
    expect(maze.width).toBe(27);
    expect(maze.height).toBe(30);
    expect(maze.catStart).toEqual({ x: 13, y: 23 });
    expect(maze.hunterStart).toEqual({ x: 13, y: 10 });
    expect(maze.doorstep).toEqual(maze.hunterStart);
    expect(maze.door).toEqual({ x: 13, y: 11 });
    expect(maze.denSlots).toEqual([
      { x: 13, y: 12 },
      { x: 11, y: 12 },
      { x: 15, y: 12 },
    ]);
    expect(maze.bonusSpawn).toEqual({ x: 13, y: 15 });
    expect(cellAt(maze, maze.door)).toBe("door");
    expect(cellAt(maze, { x: 12, y: 13 })).toBe("den");
  });

  it("lays crumbs, catnip, currents and slow tunnel tiles on separate layers", () => {
    expect(maze.crumbTiles).toHaveLength(257);
    expect(maze.catnipTiles.map((i) => ({ x: i % 27, y: Math.floor(i / 27) }))).toEqual([
      { x: 1, y: 3 },
      { x: 25, y: 3 },
      { x: 1, y: 19 },
      { x: 25, y: 19 },
    ]);
    expect(maze.currents[tileIndex(maze, { x: 2, y: 1 })]).toBe("right");
    expect(maze.currents[tileIndex(maze, { x: 21, y: 1 })]).toBe("left");
    expect(maze.crumbTiles).toContain(tileIndex(maze, { x: 2, y: 1 }));
    expect(maze.slowTiles[tileIndex(maze, { x: 0, y: 12 })]).toBe(true);
    expect(maze.slowTiles[tileIndex(maze, { x: 6, y: 12 })]).toBe(false);
  });

  it("finds the tunnel rows and wraps only along them", () => {
    expect(maze.tunnelRows).toEqual([12]);
    expect(neighbour(maze, { x: 0, y: 12 }, "left")).toEqual({ x: 26, y: 12 });
    expect(neighbour(maze, { x: 26, y: 12 }, "right")).toEqual({ x: 0, y: 12 });
    expect(neighbour(maze, { x: 0, y: 5 }, "left")).toBeNull();
    expect(neighbour(maze, { x: 5, y: 0 }, "up")).toBeNull();
  });

  it("keeps the cat out of the door and the den", () => {
    expect(isCatWater(maze, maze.door)).toBe(false);
    expect(isCatWater(maze, maze.denSlots[0])).toBe(false);
    expect(isCatWater(maze, maze.hunterStart)).toBe(true);
  });

  it("measures every shark-reachable tile's distance to the doorstep", () => {
    expect(maze.doorDistance[tileIndex(maze, maze.doorstep)]).toBe(0);
    expect(maze.doorDistance[tileIndex(maze, maze.door)]).toBe(1);
    expect(maze.doorDistance[tileIndex(maze, maze.denSlots[0])]).toBe(2);
    expect(maze.doorDistance[tileIndex(maze, { x: 0, y: 0 })]).toBe(-1);
    // Through the tunnel is shorter than around: both edge tiles are equally far.
    expect(maze.doorDistance[tileIndex(maze, { x: 0, y: 12 })]).toBe(
      maze.doorDistance[tileIndex(maze, { x: 26, y: 12 })],
    );
  });

  it("BFS respects the open predicate", () => {
    const dist = bfsDistances(maze, maze.catStart, (t) => isCatWater(maze, t));
    expect(dist[tileIndex(maze, maze.door)]).toBe(-1);
    expect(dist[tileIndex(maze, maze.doorstep)]).toBeGreaterThanOrEqual(12);
  });

  it("names the row and column of an unknown character", () => {
    const bad = withRow(FIXTURE_MAZE, 5, "#....X....................#");
    expect(() => parseMaze(bad)).toThrow(/row 5, column 5: unknown character "X"/);
  });

  it("refuses a ragged row and a wrong row count", () => {
    expect(() => parseMaze(withRow(FIXTURE_MAZE, 3, "#..#"))).toThrow(/row 3: expected 27 columns, found 4/);
    expect(() => parseMaze({ ...FIXTURE_MAZE, rows: FIXTURE_MAZE.rows.slice(1) })).toThrow(/expected 30 rows/);
  });

  it("refuses a missing or doubled marker", () => {
    const noCat = withRow(FIXTURE_MAZE, 23, "#......##.........##......#");
    expect(() => parseMaze(noCat)).toThrow(/exactly one "C", found 0/);
    const twoBonus = withRow(FIXTURE_MAZE, 20, "#......##....B....##......#");
    expect(() => parseMaze(twoBonus)).toThrow(/exactly one "B", found 2/);
  });

  it("requires the Hunter's start beside the door", () => {
    const moved = withRow(
      withRow(FIXTURE_MAZE, 10, "###### ##         ## ######"),
      15,
      "###### ##   HB    ## ######",
    );
    expect(() => parseMaze(moved)).toThrow(/"H" must sit directly above or below the door/);
  });
});
