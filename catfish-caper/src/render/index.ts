/**
 * The renderer's public API (SPEC §4.1, §8). Everything is drawn from code
 * onto a SCREEN_W × SCREEN_H logical canvas — no image, font or sprite file
 * exists in the repository. The shell owns the canvas element and its integer
 * device-pixel scale; these functions only ever see a 2D context whose
 * transform already maps one logical pixel to `scale` device pixels.
 */
export * from "./scene";
export { setCanvasFactory, type CanvasFactory } from "./pixels";

import { PAUSE_MENU, OPTIONS_MENU, TITLE_MENU, contains, guideArrows, layoutMenu, nameGridLayout, type MenuPlacement } from "./layout";
import { ABYSS } from "./palette";
import { rect } from "./pixels";
import { drawScene } from "./scenes";
import { SCREEN_H, SCREEN_W, type FrameView, type HitTarget, type MenuView, type Scene } from "./scene";
import { drawTransition } from "./transitions";

/** Reduced effects for this frame: the frame's flag, or the play view's own. */
function reduced(frame: FrameView): boolean {
  if (frame.reduceEffects) return true;
  const scene = frame.scene;
  if (scene.kind === "play") return scene.view.reduceEffects;
  if (scene.kind === "title" && scene.attract) return scene.attract.reduceEffects;
  return false;
}

/**
 * Draws one frame. Pure with respect to its arguments: it reads nothing else,
 * mutates nothing it is given, and caches only derived pixels (the sprite
 * atlas and the pre-rendered maze layer, keyed by maze id + zone).
 */
export function renderFrame(ctx: CanvasRenderingContext2D, frame: FrameView): void {
  ctx.imageSmoothingEnabled = false;
  const reduce = reduced(frame);
  rect(ctx, 0, 0, SCREEN_W, SCREEN_H, ABYSS);
  drawScene(ctx, frame.scene, reduce);
  if (frame.transition) drawTransition(ctx, frame.transition, reduce);
}

function menuHit(menu: MenuView, placement: MenuPlacement, x: number, y: number): HitTarget | null {
  const layout = layoutMenu(menu, placement);
  for (const row of layout.rows) {
    if (row.adjust) {
      if (contains(row.adjust.left, x, y)) return { kind: "menuAdjust", index: row.index, delta: -1 };
      if (contains(row.adjust.right, x, y)) return { kind: "menuAdjust", index: row.index, delta: 1 };
    }
    if (contains(row.row, x, y)) return { kind: "menuItem", index: row.index };
  }
  return null;
}

function sceneHit(scene: Scene, x: number, y: number): HitTarget | null {
  switch (scene.kind) {
    case "title":
      if (scene.menu && !scene.attract) return menuHit(scene.menu, TITLE_MENU, x, y);
      return { kind: "advance" };
    case "play":
      if (scene.overlay?.kind === "pause") return menuHit(scene.overlay.menu, PAUSE_MENU, x, y);
      if (scene.overlay?.kind === "dialog") return { kind: "advance" };
      return { kind: "field" };
    case "options":
      return menuHit(scene.menu, OPTIONS_MENU, x, y);
    case "nameEntry": {
      const cell = nameGridLayout().cells.find((c) => contains(c.rect, x, y));
      return cell ? { kind: "nameCell", col: cell.col, row: cell.row } : null;
    }
    case "guide": {
      // The page arrows turn pages (index 0 stands for "the page"); anywhere else advances the text.
      const arrows = guideArrows();
      if (scene.page > 0 && contains(arrows.left, x, y)) return { kind: "menuAdjust", index: 0, delta: -1 };
      if (scene.page < scene.pages - 1 && contains(arrows.right, x, y)) return { kind: "menuAdjust", index: 0, delta: 1 };
      return { kind: "advance" };
    }
    case "zoneCard":
    case "story":
    case "highScores":
      return { kind: "advance" };
  }
}

/**
 * What a tap at logical point (x, y) hits in this frame, using the exact
 * layout `renderFrame` draws. Null when it hits nothing interactive.
 */
export function hitTest(frame: FrameView, x: number, y: number): HitTarget | null {
  if (!(x >= 0 && y >= 0 && x < SCREEN_W && y < SCREEN_H)) return null;
  return sceneHit(frame.scene, x, y);
}
