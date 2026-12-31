export type Direction = "up" | "down" | "left" | "right";
export const ARROWS: Readonly<Record<string, Direction>> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

const visible = (el: HTMLElement): boolean => !el.closest("[hidden]");
export const controlsIn = (screen: HTMLElement): HTMLElement[] =>
  [...screen.querySelectorAll<HTMLElement>("button, input, textarea")].filter(visible);

/** The nearest control that way on the screen, by where things are drawn rather than by their order in the page. */
export function neighbour(from: HTMLElement, all: readonly HTMLElement[], way: Direction): HTMLElement | null {
  const a = from.getBoundingClientRect();
  let best: HTMLElement | null = null, least = Infinity;
  for (const el of all) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const gap = way === "down" ? b.top - a.bottom : way === "up" ? a.top - b.bottom : way === "right" ? b.left - a.right : a.left - b.right;
    // Edges may overlap by a hair; anything more is beside, not ahead.
    if (gap < -8) continue;
    const across = way === "up" || way === "down"
      ? Math.max(0, b.left - a.right, a.left - b.right) * 3 + Math.abs(b.left - a.left) * 0.1
      : Math.max(0, b.top - a.bottom, a.top - b.bottom) * 6 + Math.abs(b.top - a.top) * 0.1;
    if (gap + across < least) { least = gap + across; best = el; }
  }
  return best;
}
