import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hitTest, renderFrame, setCanvasFactory, NAME_GRID, SCREEN_H, SCREEN_W, type FrameView, type MenuView, type Scene } from "./index";
import { HUD, UI } from "./palette";
import { RasterContext, rasterFactory } from "./testing/rasterContext";
import { MAIN_MENU, OPTIONS_MENU_VIEW, PAUSE_MENU_VIEW, busyState, sampleMaze, samplePlayView } from "./testing/samples";

/**
 * SPEC §11: hitTest agrees with the drawn layout. Rather than restate the
 * layout, each test renders two frames that differ in one thing (an item's
 * label, its arrows, which cell is selected) and requires every pixel that
 * changed to hit that thing.
 */
function draw(frame: FrameView): RasterContext {
  const ctx = new RasterContext(SCREEN_W, SCREEN_H);
  renderFrame(ctx.asContext(), frame);
  return ctx;
}

function diff(a: FrameView, b: FrameView, keep: (pa: string | null, pb: string | null) => boolean = () => true) {
  const A = draw(a);
  const B = draw(b);
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y < SCREEN_H; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const pa = A.getPixel(x, y);
      const pb = B.getPixel(x, y);
      if (pa !== pb && keep(pa, pb)) out.push({ x, y });
    }
  }
  return out;
}

const frameOf = (scene: Scene): FrameView => ({ scene, transition: null });

const maze = sampleMaze();
const play = samplePlayView(maze, busyState(maze));

const MENUS: { name: string; scene: (menu: MenuView) => Scene; menu: MenuView }[] = [
  { name: "the main menu", menu: MAIN_MENU, scene: (menu) => ({ kind: "title", frame: 0, menu, attract: null }) },
  { name: "the pause menu", menu: PAUSE_MENU_VIEW, scene: (menu) => ({ kind: "play", view: play, overlay: { kind: "pause", menu } }) },
  { name: "the options menu", menu: OPTIONS_MENU_VIEW, scene: (menu) => ({ kind: "options", frame: 0, menu }) },
];

describe("hitTest agrees with the drawn layout (SPEC §11)", () => {
  beforeAll(() => setCanvasFactory(rasterFactory));
  afterAll(() => setCanvasFactory(null));

  for (const { name, menu, scene } of MENUS) {
    it(`lands every pixel of each label of ${name} on that item`, () => {
      menu.items.forEach((item, index) => {
        const blank: MenuView = { ...menu, items: menu.items.map((it, i) => (i === index ? { ...it, label: " ".repeat(it.label.length) } : it)) };
        const pixels = diff(frameOf(scene(menu)), frameOf(scene(blank)));
        expect(pixels.length, item.label).toBeGreaterThan(5);
        for (const { x, y } of pixels) expect(hitTest(frameOf(scene(menu)), x, y), `${item.label} @${x},${y}`).toEqual({ kind: "menuItem", index });
      });
    });

    it(`lands the ◀ ▶ of each adjustable row of ${name} on its adjuster, and its value on the row`, () => {
      menu.items.forEach((item, index) => {
        if (!item.adjustable) return;
        const plain: MenuView = { ...menu, items: menu.items.map((it, i) => (i === index ? { ...it, adjustable: false, value: "" } : it)) };
        const frame = frameOf(scene(menu));
        const arrows = diff(frame, frameOf(scene(plain)), (pa) => pa === UI.dimText);
        expect(arrows.length, item.label).toBeGreaterThan(6);
        const mid = arrows.reduce((s, p) => s + p.x, 0) / arrows.length;
        for (const { x, y } of arrows) {
          expect(hitTest(frame, x, y), `${item.label} @${x},${y}`).toEqual({ kind: "menuAdjust", index, delta: x < mid ? -1 : 1 });
        }
        const value = diff(frame, frameOf(scene(plain)), (pa) => pa === UI.text);
        expect(value.length, item.label).toBeGreaterThan(3);
        for (const { x, y } of value) expect(hitTest(frame, x, y)).toEqual({ kind: "menuItem", index });
      });
    });
  }

  it("lands every pixel of a selected name-grid cell on that cell", () => {
    NAME_GRID.forEach((line, row) => {
      line.forEach((_, col) => {
        const other = col === 0 && row === 0 ? { col: 1, row: 0 } : { col: 0, row: 0 };
        const scene = (cursor: { col: number; row: number }): Scene => ({ kind: "nameEntry", frame: 0, score: 1000, name: "AB", cursor });
        const pixels = diff(frameOf(scene({ col, row })), frameOf(scene(other)), (_, pb) => pb === UI.paper);
        expect(pixels.length).toBeGreaterThan(20);
        for (const { x, y } of pixels) expect(hitTest(frameOf(scene({ col, row })), x, y)).toEqual({ kind: "nameCell", col, row });
      });
    });
  });

  it("lands the Field Guide's page arrows on page turns", () => {
    const guide = (page: number): Scene => ({
      kind: "guide",
      frame: 0,
      page,
      pages: 3,
      subject: "cat",
      dialog: { lines: ["A"], shown: 1, more: false },
    });
    const left = diff(frameOf(guide(1)), frameOf(guide(0)), (pa) => pa === HUD.label);
    expect(left.length).toBeGreaterThan(5);
    for (const { x, y } of left) expect(hitTest(frameOf(guide(1)), x, y)).toEqual({ kind: "menuAdjust", index: 0, delta: -1 });
    const right = diff(frameOf(guide(1)), frameOf(guide(2)), (pa) => pa === HUD.label);
    expect(right.length).toBeGreaterThan(5);
    for (const { x, y } of right) expect(hitTest(frameOf(guide(1)), x, y)).toEqual({ kind: "menuAdjust", index: 0, delta: 1 });
  });

  it("advances on a dialog, a PRESS START prompt or a card, and swipes on the field", () => {
    const dialog = { lines: ["HELLO"], shown: 5, more: false };
    expect(hitTest(frameOf({ kind: "title", frame: 0, menu: null, attract: null }), 100, 100)).toEqual({ kind: "advance" });
    expect(hitTest(frameOf({ kind: "story", frame: 0, page: 0, dialog }), 5, 5)).toEqual({ kind: "advance" });
    expect(hitTest(frameOf({ kind: "zoneCard", frame: 0, zone: "kelp", mazeName: "X", level: 1 }), 5, 5)).toEqual({ kind: "advance" });
    expect(hitTest(frameOf({ kind: "highScores", frame: 0, rows: [], highlight: null }), 5, 5)).toEqual({ kind: "advance" });
    expect(hitTest(frameOf({ kind: "play", view: play, overlay: { kind: "dialog", dialog } }), 108, 136)).toEqual({ kind: "advance" });
    expect(hitTest(frameOf({ kind: "play", view: play, overlay: null }), 108, 136)).toEqual({ kind: "field" });
  });

  it("hits nothing off the screen, or between a menu's rows and the screen edge", () => {
    const title = frameOf({ kind: "title", frame: 0, menu: MAIN_MENU, attract: null });
    expect(hitTest(title, -1, 10)).toBeNull();
    expect(hitTest(title, SCREEN_W, 10)).toBeNull();
    expect(hitTest(title, 2, 2)).toBeNull();
    expect(hitTest(frameOf({ kind: "nameEntry", frame: 0, score: 1, name: "", cursor: { col: 0, row: 0 } }), 2, 2)).toBeNull();
  });
});
