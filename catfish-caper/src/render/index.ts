/**
 * The renderer's public API (SPEC §4.1, §8). Everything is drawn from code
 * onto a SCREEN_W × SCREEN_H logical canvas — no image, font or sprite file
 * exists in the repository. The shell owns the canvas element and its integer
 * device-pixel scale; these functions only ever see a 2D context whose
 * transform already maps one logical pixel to `scale` device pixels.
 */
export * from "./scene";

import type { FrameView, HitTarget } from "./scene";

function unimplemented(name: string): never {
  throw new Error(`render: ${name} is not implemented yet`);
}

/**
 * Draws one frame. Pure with respect to its arguments: it reads nothing else,
 * mutates nothing it is given, and caches only derived pixels (the sprite
 * atlas and the pre-rendered maze layer, keyed by maze id + zone).
 */
export function renderFrame(ctx: CanvasRenderingContext2D, frame: FrameView): void {
  void ctx;
  void frame;
  unimplemented("renderFrame");
}

/**
 * What a tap at logical point (x, y) hits in this frame, using the exact
 * layout `renderFrame` draws. Null when it hits nothing interactive.
 */
export function hitTest(frame: FrameView, x: number, y: number): HitTarget | null {
  void frame;
  void x;
  void y;
  return unimplemented("hitTest");
}
