import { TUNING } from "../engine/tuning.ts";

/**
 * Where the pangolin is on the screen, and where words may go so that none is ever printed on it.
 * Everything here is in CSS pixels of the stage.
 */
export interface Box { left: number; top: number; right: number; bottom: number }

/** The pangolin never gets smaller than this on the screen, ball diameter. */
const FLOOR_PX = 34;
/** How much larger than life the pangolin is drawn, so that it never gets smaller than that. */
export const sizeFor = (zoom: number): number => Math.max(1, FLOOR_PX / (TUNING.radius * 2 * zoom));

/** A ball's worth, for before the first pose has been measured. */
export const BALL_REACH: Box = { left: -28, top: -50, right: 28, bottom: 6 };
/** `reach` is how far the pose stretches from where the pangolin meets the ground, which is at (sx, sy) on the screen. */
export function bodyBox(reach: Box, sx: number, sy: number, zoom: number): Box {
  const k = sizeFor(zoom) * zoom;
  return { left: sx + reach.left * k, top: sy + reach.top * k, right: sx + reach.right * k, bottom: sy + reach.bottom * k };
}

/** A stage this low gets the compact label. Written again in src/ui/screens.css. */
export const LOW = 500;
/** The corner the score label may fill, with a six-figure score and a ghost to race. */
export const labelCorner = (height: number): { right: number; bottom: number } => (height <= LOW ? { right: 215, bottom: 84 } : { right: 235, bottom: 132 });
/** Notices go to the right of the pangolin, or, on an upright screen with no room there, in a band under the label. */
export const notices = (width: number, height: number): { left: number; bottom: number } => (width > height ? { left: width * 0.46, bottom: 0 } : { left: 0, bottom: 270 });

/** The pangolin's highest place on the screen in play: clear of the label, and of notices if they run above it. */
export const ceiling = (width: number, height: number): number => Math.max(labelCorner(height).bottom, notices(width, height).bottom) + 6;

/** Where the sleeping pangolin lies on a wide stage: in the strip the result panel leaves free. The panel's sizes are in src/ui/screens.css. */
export function bedside(width: number, height: number): number {
  const strip = height <= LOW ? width - 24 - Math.min(500, width - 24 - 140) : width - Math.min(130, Math.max(24, width * 0.07)) - Math.min(560, width * 0.6);
  return Math.min(width * 0.33, Math.max(strip / 2, strip - 90));
}

export interface Item { half: number; tall: number }
export type Side = "above" | "ahead";
const GAP = 12;

/**
 * Stacks words clear of the pangolin: above it and a little behind while there is room, otherwise ahead of it.
 * `was` makes the choice sticky, so a word near the limit does not hop to and fro.
 */
export function stack(items: readonly Item[], body: Box, sx: number, height: number, was: Side): { side: Side; at: { x: number; y: number }[] } {
  const corner = labelCorner(height), tall = items.reduce((n, i) => n + i.tall, 0), widest = items.reduce((n, i) => Math.max(n, i.half), 0);
  const above = (half: number) => Math.max(half + 10, sx + 20 - half);
  // Words that would reach into the label's corner have to stay below it.
  const top = above(widest) - widest < corner.right ? corner.bottom : 8;
  const side: Side = body.top - GAP - tall >= top + (was === "above" ? 0 : 24) ? "above" : "ahead";
  let y = side === "above" ? body.top - GAP : Math.max(corner.bottom, body.top);
  const at = items.map(({ half, tall: h }) => {
    if (side === "above") { y -= h; return { x: above(half), y: y + h / 2 }; }
    y += h; return { x: body.right + GAP + half, y: y - h / 2 };
  });
  return { side, at };
}
