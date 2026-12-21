import { describe, expect, it } from "vitest";

import { MAZE_HEIGHT, MAZE_WIDTH, parseMaze, validateMaze, type ZoneId } from "@/engine";

import { MAZES } from ".";

describe("content mazes (SPEC §3.9, §11)", () => {
  it("ships four mazes, one per zone, in play order", () => {
    expect(MAZES.map((m) => m.zone)).toEqual<ZoneId[]>(["shallows", "kelp", "wreck", "trench"]);
    expect(new Set(MAZES.map((m) => m.id)).size).toBe(MAZES.length);
  });

  describe.each(MAZES.map((m) => [m.id, m] as const))("%s", (_id, def) => {
    const maze = parseMaze(def);

    it("parses at full size", () => {
      expect(def.rows).toHaveLength(MAZE_HEIGHT);
      for (const row of def.rows) expect(Array.from(row)).toHaveLength(MAZE_WIDTH);
    });

    // The validator's `start` rule covers the 12-tile start distance.
    it("breaks no validator rule", () => {
      expect(validateMaze(maze)).toEqual([]);
    });

    it("has at least one current run", () => {
      expect(maze.currents.some((c) => c !== null)).toBe(true);
    });

    it("has an upper-case name of at most 14 characters", () => {
      expect(def.name).toMatch(/^[A-Z0-9 ]{1,14}$/);
    });
  });
});
