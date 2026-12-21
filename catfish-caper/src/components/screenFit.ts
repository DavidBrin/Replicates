/**
 * Integer device-pixel scaling (SPEC §8.1, research 03 §4.1).
 *
 * The logical screen is SCREEN_W × SCREEN_H. Its backing store is an exact
 * integer multiple of that in DEVICE pixels — the largest that fits the box —
 * so every logical pixel is the same whole number of device pixels even on a
 * 2.625-DPR Android, and nearest-neighbour scaling has nothing to round. The
 * CSS size is the backing size divided by the DPR; the rest of the box is
 * letterbox.
 */
import { SCREEN_H, SCREEN_W } from "@/render/scene";

export interface ScreenFit {
  /** Device pixels per logical pixel (≥ 1). */
  readonly scale: number;
  readonly backingW: number;
  readonly backingH: number;
  readonly cssW: number;
  readonly cssH: number;
}

export function fitScreen(boxW: number, boxH: number, dpr: number): ScreenFit {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const fits = Math.floor(Math.min((boxW * ratio) / SCREEN_W, (boxH * ratio) / SCREEN_H));
  const scale = Math.max(1, Number.isFinite(fits) ? fits : 1);
  const backingW = SCREEN_W * scale;
  const backingH = SCREEN_H * scale;
  return { scale, backingW, backingH, cssW: backingW / ratio, cssH: backingH / ratio };
}

/** A pointer's client position to a logical screen point. */
export function toLogical(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  return {
    x: rect.width > 0 ? ((clientX - rect.left) * SCREEN_W) / rect.width : 0,
    y: rect.height > 0 ? ((clientY - rect.top) * SCREEN_H) / rect.height : 0,
  };
}
