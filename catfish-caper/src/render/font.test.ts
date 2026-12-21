/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

import { MAZES } from "@/content";
import { GUIDE_PAGES, LEVEL_CLEAR_LINES, STORY_PAGES, ZONE_NAMES } from "@/content/text";

import { GLYPH_CHARS, GLYPH_H, GLYPH_W, glyphRows, hasGlyph, textWidth } from "./font";
import { NAME_GRID } from "./scene";

const renderSources = import.meta.glob(["./**/*.ts", "!./**/*.test.ts", "!./testing/**"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** Every string literal the renderer itself draws. */
function renderStrings(): string[] {
  const out: string[] = [];
  for (const text of Object.values(renderSources)) {
    for (const m of text.matchAll(/draw(?:Text|TextCentred|TextRight)\(ctx,\s*"([^"]*)"/g)) out.push(m[1] ?? "");
  }
  return out;
}

/** The labels the shell's menus use (SPEC §7) — the menu text the renderer will be handed. */
const MENU_TEXT = [
  "NEW GAME",
  "FIELD GUIDE",
  "HIGH SCORES",
  "OPTIONS",
  "PAUSED",
  "RESUME",
  "QUIT",
  "SFX",
  "MUSIC",
  "TOUCH",
  "DPAD",
  "SWIPE",
  "EFFECTS",
  "AUTO",
  "FULL",
  "LESS",
  "SPEED",
  "100%",
  "85%",
  "70%",
  "VIBRATE",
  "ON",
  "OFF",
  "RESET SCORES",
  "SURE?",
  "BACK",
  "0 1 2 3 4 5 6 7 8 9 10",
  "GAME OVER",
  "TIDBIT",
];

function missing(texts: readonly string[]): string[] {
  const out = new Set<string>();
  for (const t of texts) for (const ch of Array.from(t)) if (!hasGlyph(ch)) out.add(ch);
  return [...out];
}

describe("the bitmap font (SPEC §8.5)", () => {
  it("draws every glyph as 5×7", () => {
    for (const ch of GLYPH_CHARS) {
      const rows = glyphRows(ch);
      expect(rows, ch).toHaveLength(GLYPH_H);
      for (const row of rows) expect(row, ch).toHaveLength(GLYPH_W);
    }
  });

  it("covers A–Z, 0–9, the SPEC punctuation and the five symbols", () => {
    const required = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.,'-:/%×♥★▶▼◀";
    expect(missing([required])).toEqual([]);
  });

  it("covers every character in content/ (story, guide, zone names, level-clear lines, maze names)", () => {
    const texts = [
      ...STORY_PAGES.flat(),
      ...GUIDE_PAGES.flatMap((p) => [p.title, ...p.boxes.flat()]),
      ...Object.values(ZONE_NAMES),
      ...LEVEL_CLEAR_LINES.flat(),
      ...MAZES.map((m) => m.name),
    ];
    expect(missing(texts)).toEqual([]);
  });

  it("covers every NAME_GRID cell", () => {
    expect(missing(NAME_GRID.flat())).toEqual([]);
  });

  it("covers every menu label and every string the renderer draws itself", () => {
    const own = renderStrings();
    expect(own.length).toBeGreaterThan(5);
    expect(missing([...MENU_TEXT, ...own])).toEqual([]);
  });

  it("draws lower case as upper case and measures 8 px a character", () => {
    expect(hasGlyph("q")).toBe(true);
    expect(glyphRows("q")).toEqual(glyphRows("Q"));
    expect(textWidth("SWIM!")).toBe(40);
  });
});
