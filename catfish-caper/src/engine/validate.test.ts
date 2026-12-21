import { describe, expect, it } from "vitest";

import { parseMaze } from "./maze";
import { FIXTURE_MAZE } from "./testing/fixtures";
import type { MazeDef, MazeIssue, MazeRule } from "./types";
import { validateMaze } from "./validate";

/** One tile edit: column, row, new character. */
type Edit = readonly [x: number, y: number, ch: string];

const MIRROR: Readonly<Record<string, string>> = { "<": ">", ">": "<" };

/** The same edit on both halves, so a fixture stays symmetric unless it means not to. */
function both(...edits: Edit[]): Edit[] {
  return edits.flatMap(([x, y, ch]) => (x === 13 ? [[x, y, ch] as Edit] : [[x, y, ch] as Edit, [26 - x, y, MIRROR[ch] ?? ch] as Edit]));
}

function edited(edits: readonly Edit[]): MazeDef {
  const rows = FIXTURE_MAZE.rows.map((r) => Array.from(r));
  for (const [x, y, ch] of edits) (rows[y] as string[])[x] = ch;
  return { ...FIXTURE_MAZE, rows: rows.map((r) => r.join("")) };
}

function issuesOf(edits: readonly Edit[]): MazeIssue[] {
  return validateMaze(parseMaze(edited(edits)));
}

function rulesOf(issues: readonly MazeIssue[]): MazeRule[] {
  return [...new Set(issues.map((i) => i.rule))].sort();
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

describe("validateMaze (SPEC §3.9)", () => {
  it("passes the clean fixture with no issues", () => {
    expect(validateMaze(parseMaze(FIXTURE_MAZE))).toEqual([]);
  });

  it("never mutates the maze it reads", () => {
    const maze = deepFreeze(parseMaze(FIXTURE_MAZE));
    expect(() => validateMaze(maze)).not.toThrow();
  });

  it("connected: reports a loop the cat cannot reach", () => {
    // Cut the bottom corner loops (rows 26–28, columns 1–6) off from everything else.
    const issues = issuesOf(both([1, 24, "#"], [1, 25, "#"], [6, 24, "#"], [6, 25, "#"], [7, 28, "#"], [8, 28, "#"]));
    expect(rulesOf(issues)).toEqual(["connected"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "connected", at: { x: 1, y: 27 } }));
  });

  it("deadEnd: reports a stub (a stub's one edge is also a bridge, so both fire)", () => {
    const issues = issuesOf([[13, 27, "."]]);
    expect(rulesOf(issues)).toEqual(["bridge", "deadEnd"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "deadEnd", at: { x: 13, y: 27 } }));
  });

  it("wideOpen: reports a 2×2 block of water", () => {
    const issues = issuesOf([[13, 9, "."]]);
    expect(rulesOf(issues)).toEqual(["wideOpen"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "wideOpen", at: { x: 12, y: 9 } }));
  });

  it("symmetry: reports food that does not mirror", () => {
    const issues = issuesOf([[1, 1, " "]]);
    expect(rulesOf(issues)).toEqual(["symmetry"]);
    expect(issues[0]?.at).toEqual({ x: 1, y: 1 });
  });

  it("symmetry: reports walls that do not mirror", () => {
    expect(rulesOf(issuesOf([[25, 5, "#"], [24, 5, "#"]]))).toContain("symmetry");
  });

  it("symmetry: currents must mirror left for right", () => {
    // Both halves flowing right is not a mirror image.
    const issues = issuesOf([[21, 1, ">"], [22, 1, ">"], [23, 1, ">"], [24, 1, ">"]]);
    expect(rulesOf(issues)).toEqual(["symmetry"]);
  });

  it("symmetry: the bubble treasure's spawn is exempt", () => {
    // Move B off the centre column: its mirror tile keeps a crumb.
    const issues = issuesOf([[13, 15, " "], [12, 15, "B"]]);
    expect(issues).toEqual([]);
  });

  it("tunnel: reports a maze with no tunnel row", () => {
    const issues = issuesOf(both([0, 12, "#"], [1, 12, "#"], [2, 12, "#"], [3, 12, "#"], [4, 12, "#"], [5, 12, "#"]));
    expect(rulesOf(issues)).toEqual(["tunnel"]);
  });

  it("tunnel: reports a tunnel mouth with open water above it", () => {
    const issues = issuesOf(both([0, 11, "t"]));
    expect(rulesOf(issues)).toEqual(["tunnel"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "tunnel", at: { x: 0, y: 12 } }));
  });

  it("den: reports a den that opens onto water", () => {
    const issues = issuesOf(both([10, 13, "D"]));
    expect(rulesOf(issues)).toEqual(["den"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "den", at: { x: 10, y: 13 } }));
  });

  it("start: reports a cat that starts beside the doorstep", () => {
    const issues = issuesOf([[13, 23, " "], [12, 10, "C"]]);
    expect(rulesOf(issues)).toEqual(["start"]);
    expect(issues[0]?.at).toEqual({ x: 12, y: 10 });
  });

  it("catnip: reports a missing quadrant and a sprig on the centre column", () => {
    const issues = issuesOf([...both([1, 3, "."]), [13, 5, "o"]]);
    expect(rulesOf(issues)).toEqual(["catnip"]);
    const messages = issues.map((i) => i.message).join("\n");
    expect(messages).toMatch(/expected 4 catnip, found 3/);
    expect(messages).toMatch(/centre column/);
    expect(messages).toMatch(/no catnip in the top-left quadrant/);
  });

  it("catnip: reports a sprig too close to the cat's start", () => {
    const issues = issuesOf(both([1, 19, "."], [9, 23, "o"]));
    expect(rulesOf(issues)).toEqual(["catnip"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "catnip", at: { x: 9, y: 23 } }));
  });

  it("catnip: reports two sprigs in one quadrant", () => {
    const issues = issuesOf(both([1, 19, "."], [1, 5, "o"]));
    expect(rulesOf(issues)).toEqual(["catnip"]);
    expect(issues.map((i) => i.message).join("\n")).toMatch(/second catnip in the top-left/);
  });

  it("crumbCount: reports too few crumbs", () => {
    const blank = (y: number): Edit[] => Array.from({ length: 25 }, (_, i) => [i + 1, y, " "] as Edit);
    const issues = issuesOf([...blank(5), ...blank(28), ...both(...blank(17).filter(([x]) => x < 13))]);
    expect(rulesOf(issues)).toEqual(["crumbCount"]);
    expect(issues[0]?.message).toMatch(/183 crumbs/);
  });

  it("crumbCount: reports too many crumbs", () => {
    // Fill the empty lanes around the den with crumbs.
    const fill: Edit[] = [];
    for (const y of [10, 15]) for (const x of [9, 10, 11, 12]) fill.push(...both([x, y, "."]));
    for (const y of [11, 12, 13, 14, 16]) fill.push(...both([9, y, "."], [6, y, "."]));
    const issues = issuesOf(fill);
    expect(rulesOf(issues)).toEqual(["crumbCount"]);
  });

  it("currents: reports a run shorter than 3 tiles", () => {
    const issues = issuesOf(both([4, 1, "."], [5, 1, "."]));
    expect(rulesOf(issues)).toEqual(["currents"]);
    expect(issues).toContainEqual(expect.objectContaining({ rule: "currents", at: { x: 2, y: 1 } }));
  });

  it("currents: reports a current flowing into a wall", () => {
    // A corner tile: up from (1, 1) is the border.
    const issues = issuesOf(both([1, 4, "^"], [1, 2, "^"], [1, 1, "^"]));
    expect(rulesOf(issues)).toEqual(["currents"]);
    expect(issues.map((i) => i.message).join("\n")).toMatch(/\(1, 1\) flows up but up of it is not open water/);
  });

  it("currents: reports a current beside one flowing the other way", () => {
    const issues = issuesOf(both([6, 1, "<"], [7, 1, "<"], [8, 1, "<"]));
    expect(rulesOf(issues)).toEqual(["currents"]);
    expect(issues.map((i) => i.message).join("\n")).toMatch(/beside an opposite current/);
  });

  it("bridge: reports a corridor that lies on no loop", () => {
    // The bottom corner loops hang off the rest by column 1 alone.
    const issues = issuesOf(both([6, 24, "#"], [6, 25, "#"], [7, 28, "#"], [8, 28, "#"]));
    expect(rulesOf(issues)).toEqual(["bridge"]);
    expect(issues.some((i) => i.at?.x === 1 && i.at.y >= 23 && i.at.y <= 25)).toBe(true);
  });

  it("returns every broken rule at once", () => {
    const issues = issuesOf([[13, 9, "."], [1, 1, " "]]);
    expect(rulesOf(issues)).toEqual(["symmetry", "wideOpen"]);
  });
});
