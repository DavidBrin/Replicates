import { createRng } from "../engine/prng.ts";
import { gouge, type PathSink } from "../render/carve.ts";
import { h, svg } from "./dom.ts";

/** Writes the shared gouge into an SVG path string, so screens are cut with the same tool as the world. */
export class PathText implements PathSink {
  d = "";
  private put(op: string, ...n: number[]): void { this.d += op + n.map((v) => Math.round(v * 10) / 10).join(" "); }
  moveTo(x: number, y: number): void { this.put("M", x, y); }
  lineTo(x: number, y: number): void { this.put("L", x, y); }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void { this.put("Q", a, b, x, y); }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void { this.put("C", a, b, c, d, x, y); }
  closePath(): void { this.d += "Z"; }
}

/** A rectangle cut freehand with a knife: straight facets, slightly out of true, corners nicked. */
export function cutEdge(width: number, height: number, seed: number, wobble = 4): string {
  const rng = createRng(seed); const p = new PathText();
  const corners = [[0, 0], [width, 0], [width, height], [0, height]] as const;
  let first = true;
  corners.forEach(([x0, y0], i) => {
    const [x1, y1] = corners[(i + 1) % 4]!;
    const len = Math.hypot(x1 - x0, y1 - y0) || 1; const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (let at = rng.range(2, 9); at < len - 4; at += rng.range(38, 120)) {
      // Always inward, so the block never outgrows its box.
      const cut = rng.range(0, wobble); const x = x0 + ux * at - uy * cut, y = y0 + uy * at + ux * cut;
      if (first) { p.moveTo(x, y); first = false; } else p.lineTo(x, y);
    }
  });
  p.closePath();
  return p.d;
}

/** The ridges a gouge leaves around the edge of a cleared block, thickest at two corners. */
export function chatter(width: number, height: number, seed: number): string {
  const rng = createRng(seed ^ 0x5eed); const p = new PathText();
  const corner = (cx: number, cy: number, sx: number, sy: number, reach: number, rows: number) => {
    for (let row = 0; row < rows; row++) {
      let at = rng.range(8, 20);
      const end = reach * (1 - row * 0.19) * rng.range(0.8, 1.1);
      const inset = 9 + row * 6.5;
      while (at < end) {
        const len = rng.range(16, 38);
        const x = cx + sx * (at + row * 3), y = cy + sy * (inset + rng.range(-1, 1));
        gouge(p, x, y, x + sx * len, y + sy * rng.range(-1.5, 1.5), rng.range(1.7, 3), rng.range(-1.5, 1.5));
        at += len + rng.range(5, 16);
      }
    }
  };
  corner(width, height, -1, -1, Math.min(230, width * 0.45), 4);
  corner(0, 0, 1, 1, Math.min(110, width * 0.22), 2);
  return p.d;
}

export interface Sheet { el: HTMLElement; body: HTMLElement; fit(): void }
/**
 * A panel printed as one solid ink block with a second ink behind it. The cut edge is drawn for
 * the panel's real size, so facets keep their length instead of stretching.
 */
export function sheet(seed: number, head: Node | null, ...content: Node[]): Sheet {
  const art = svg('<svg aria-hidden="true"><path class="sheet-second"/><path class="sheet-block"/><path class="sheet-cuts"/></svg>', "sheet-art");
  const [second, ink, cuts] = [...art.querySelectorAll("path")] as [SVGPathElement, SVGPathElement, SVGPathElement];
  const body = h("div", { class: "sheet-body" }, ...content);
  const el = h("div", { class: "sheet" }, art, head, body);
  let last = "";
  // A cut across the foot of the block while there is more to scroll to; many phones hide the bar.
  const more = svg('<svg class="sheet-more" viewBox="0 0 120 14" aria-hidden="true"><path d="M2 3Q30 1 52 4L60 11 68 4Q92 1 118 3 94 5 71 8L60 14 49 8Q28 5 2 3Z"/></svg>', "sheet-more");
  body.after(more);
  const mark = () => more.toggleAttribute("hidden", body.scrollTop + body.clientHeight >= body.scrollHeight - 16);
  body.addEventListener("scroll", mark, { passive: true });
  const fit = () => {
    mark();
    const w = el.clientWidth, t = el.clientHeight;
    if (w === 0 || `${w} ${t}` === last) return;
    last = `${w} ${t}`;
    art.setAttribute("viewBox", `0 0 ${w} ${t}`);
    second.setAttribute("d", cutEdge(w, t, seed + 1)); ink.setAttribute("d", cutEdge(w, t, seed)); cuts.setAttribute("d", chatter(w, t, seed));
  };
  if (typeof ResizeObserver === "function") { const watch = new ResizeObserver(fit); watch.observe(el); for (const part of content) if (part instanceof Element) watch.observe(part); }
  return { el, body, fit };
}

/** The share of a moon still lit, as one path: full at 1, a thinning crescent, gone at 0. */
export function litMoon(share: number, r: number): string {
  const s = Math.max(0, Math.min(1, share));
  if (s <= 0) return "";
  if (s >= 1) return `M0 ${-r}A${r} ${r} 0 1 0 0 ${r}A${r} ${r} 0 1 0 0 ${-r}Z`;
  const bulge = Math.abs(1 - 2 * s) * r;
  return `M0 ${-r}A${r} ${r} 0 0 0 0 ${r}A${bulge.toFixed(2)} ${r} 0 0 ${s > 0.5 ? 0 : 1} 0 ${-r}Z`;
}

// Icons are cut the same way: heavy, straight facets, no strokes of even width.
const icon = (paths: string) => `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">${paths}</svg>`;
export const ICONS = {
  pause: icon('<path d="M7 5 13.5 4 14 27.5 7.6 28ZM18.4 4.4 25 4.8 24.6 28 18 27.4Z"/>'),
  sound: icon('<path d="M2 12 8 11.4 15 5 15.6 27 8.4 21 2.4 20.6Z"/><path d="M18 11.4 20.4 9.6Q25 16 20.8 22.4L18.4 20.8Q21.4 16 18 11.4ZM23 7.2 25.2 5.4Q33 16 25.6 26.8L23.4 25.2Q29 16 23 7.2Z"/>'),
  muted: icon('<path d="M2 12 8 11.4 15 5 15.6 27 8.4 21 2.4 20.6Z"/><path d="M18.4 12.4 20.6 10.2 29.6 19.8 27.4 22ZM27.2 10 29.6 12.2 20.8 22 18.4 19.8Z"/>'),
  done: icon('<path d="M4 17 8.6 13 13.4 18.6 25 5 29 9.4 13.8 27.4Z"/>'),
  todo: icon('<path fill-rule="evenodd" d="M6 6.6 26 5.4 26.8 25.6 6.8 26.8ZM9.6 9.8 9.9 23.3 23.4 22.8 22.8 9Z"/>'),
} as const;
