import type { Box } from "../keepout.ts";

export interface Tape {
  /** Takes the path calls a silhouette makes and prints nothing. */
  readonly ctx: CanvasRenderingContext2D;
  /** The box round everything since the last call, in the units outside every transform. */
  take(): Box;
}

/** A context that only measures. Curves count by their control points, which can only make the box larger. */
export function createTape(): Tape {
  let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0;
  const saved: number[][] = [];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  const at = (x: number, y: number) => {
    const X = a * x + c * y + e, Y = b * x + d * y + f;
    left = Math.min(left, X); right = Math.max(right, X); top = Math.min(top, Y); bottom = Math.max(bottom, Y);
  };
  const none = () => undefined;
  const ctx = {
    beginPath: none, closePath: none,
    save() { saved.push([a, b, c, d, e, f]); },
    restore() { [a, b, c, d, e, f] = saved.pop() as [number, number, number, number, number, number]; },
    translate(x: number, y: number) { e += a * x + c * y; f += b * x + d * y; },
    scale(x: number, y: number) { a *= x; b *= x; c *= y; d *= y; },
    rotate(t: number) { const cos = Math.cos(t), sin = Math.sin(t); [a, b, c, d] = [a * cos + c * sin, b * cos + d * sin, c * cos - a * sin, d * cos - b * sin]; },
    moveTo: at, lineTo: at,
    quadraticCurveTo(x1: number, y1: number, x: number, y: number) { at(x1, y1); at(x, y); },
    arc(x: number, y: number, r: number) { at(x - r, y - r); at(x + r, y - r); at(x - r, y + r); at(x + r, y + r); },
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    take() { const box = { left, top, right, bottom }; left = top = Infinity; right = bottom = -Infinity; return box; },
  };
}
