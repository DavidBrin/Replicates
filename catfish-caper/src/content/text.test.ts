import { describe, expect, it } from "vitest";

import { MAZES, mazeForLevel, zoneForLevel } from ".";
import {
  BOX_LINE_CHARS,
  BOX_LINES,
  GUIDE_PAGES,
  LEVEL_CLEAR_LINES,
  STORY_PAGES,
  TITLE_CHARS,
  ZONE_NAMES,
  type GuideSubject,
} from "./text";

/** Every character the 5×7 font draws (SPEC §8.5). */
const GLYPHS = new Set(Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.,'-:/%× ♥★▶▼◀"));

const BOXES: readonly (readonly string[])[] = [
  ...STORY_PAGES,
  ...GUIDE_PAGES.flatMap((p) => p.boxes),
  ...LEVEL_CLEAR_LINES,
];
const TITLES: readonly string[] = [
  ...GUIDE_PAGES.map((p) => p.title),
  ...Object.values(ZONE_NAMES),
  ...MAZES.map((m) => m.name),
];

describe("content text (SPEC §7, §8.5, §11)", () => {
  it("fits every text box: 1–2 lines of at most 24 characters", () => {
    for (const box of BOXES) {
      expect(box.length, JSON.stringify(box)).toBeGreaterThanOrEqual(1);
      expect(box.length, JSON.stringify(box)).toBeLessThanOrEqual(BOX_LINES);
      for (const line of box) {
        expect(Array.from(line).length, line).toBeLessThanOrEqual(BOX_LINE_CHARS);
        expect(line.trim(), line).toBe(line);
        expect(line.length, "no empty lines").toBeGreaterThan(0);
      }
    }
  });

  it("keeps titles, zone names and maze names to 14 characters", () => {
    for (const title of TITLES) expect(Array.from(title).length, title).toBeLessThanOrEqual(TITLE_CHARS);
  });

  it("uses only characters the font has a glyph for", () => {
    for (const text of [...BOXES.flat(), ...TITLES]) {
      for (const ch of Array.from(text)) expect(GLYPHS.has(ch), `${JSON.stringify(ch)} in "${text}"`).toBe(true);
    }
  });

  it("tells a 4–6 page story", () => {
    expect(STORY_PAGES.length).toBeGreaterThanOrEqual(4);
    expect(STORY_PAGES.length).toBeLessThanOrEqual(6);
  });

  it("covers every Field Guide subject, each shark included", () => {
    const subjects = new Set(GUIDE_PAGES.map((p) => p.subject));
    const all: GuideSubject[] = ["cat", "food", "catnip", "ink", "bonus", "current", "hunter", "ambusher", "pincer", "shy"];
    for (const s of all) expect(subjects.has(s), s).toBe(true);
    for (const page of GUIDE_PAGES) expect(page.boxes.length, page.title).toBeGreaterThan(0);
    expect(GUIDE_PAGES.map((p) => p.title)).toContain("CONTROLS");
  });

  it("names the four sharks in the story", () => {
    const story = STORY_PAGES.flat().join(" ");
    for (const name of ["GNASH", "MALLET", "JAG", "NUB"]) expect(story).toContain(name);
  });

  it("has several level-clear lines", () => {
    expect(LEVEL_CLEAR_LINES.length).toBeGreaterThanOrEqual(4);
  });
});

describe("mazeForLevel (SPEC §2)", () => {
  it("plays two levels per zone, cycling through all four", () => {
    const zones = Array.from({ length: 18 }, (_, i) => zoneForLevel(i + 1));
    expect(zones).toEqual([
      "shallows", "shallows", "kelp", "kelp", "wreck", "wreck", "trench", "trench",
      "shallows", "shallows", "kelp", "kelp", "wreck", "wreck", "trench", "trench",
      "shallows", "shallows",
    ]);
    expect(mazeForLevel(1)).toBe(MAZES[0]);
    expect(mazeForLevel(8)).toBe(MAZES[3]);
    expect(mazeForLevel(9)).toBe(MAZES[0]);
  });

  it("treats levels below 1 as level 1", () => {
    expect(mazeForLevel(0)).toBe(MAZES[0]);
    expect(mazeForLevel(-3)).toBe(MAZES[0]);
  });
});
