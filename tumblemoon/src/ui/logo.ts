import { createRng } from "../engine/prng.ts";
import { gouge } from "../render/carve.ts";
import { svg } from "./dom.ts";
import { PathText } from "./print.ts";

type Points = readonly number[];
interface Letter { width: number; outline: Points; holes?: readonly Points[]; /** Left edge of its foot, where the gouge marks go. */ foot?: number }

// Drawn by hand on a 100-unit body: straight knife cuts only, no edge quite square.
const LETTERS: Record<string, Letter> = {
  T: { width: 76, foot: 25, outline: [0, 4, 37, 0, 75, 2, 77, 28, 52, 30, 54, 99, 25, 101, 23, 31, 1, 33] },
  U: { width: 78, foot: 5, outline: [0, 1, 28, 3, 29, 60, 33, 71, 42, 73, 49, 66, 48, 2, 78, 0, 77, 66, 67, 89, 48, 101, 26, 99, 8, 86, 1, 65] },
  M: { width: 100, outline: [2, 100, 4, 2, 32, 0, 50, 36, 69, 1, 96, 3, 100, 99, 72, 101, 70, 55, 54, 84, 43, 83, 30, 53, 29, 98] },
  B: { width: 76, outline: [1, 2, 46, 0, 64, 8, 70, 25, 66, 40, 56, 48, 70, 56, 76, 73, 69, 91, 51, 100, 0, 101], holes: [[28, 21, 28, 39, 40, 38, 45, 30, 41, 21], [27, 59, 28, 80, 43, 79, 49, 69, 43, 59]] },
  L: { width: 62, outline: [1, 0, 30, 3, 28, 73, 61, 70, 63, 98, 0, 101] },
  E: { width: 64, outline: [2, 2, 62, 0, 61, 26, 29, 28, 29, 38, 54, 36, 53, 60, 29, 62, 28, 74, 64, 72, 62, 100, 0, 99] },
  N: { width: 86, outline: [1, 101, 3, 1, 30, 0, 57, 46, 56, 3, 84, 1, 86, 99, 60, 100, 30, 53, 30, 98] },
};

/** Both lines sit on the brow of the same hill, so the letters roll over its crest. */
const CREST = { x: 262, radius: 1050 };

export function logoMarkup(): string {
  const rng = createRng(1907);
  const body = new PathText(), cuts = new PathText(), moons = new PathText(), maria = new PathText(), dark = new PathText(), rays = new PathText();
  const over = (x: number, y: number, top: number): [number, number] => {
    // Bend the flat line round the hill: along the arc, then out along its spoke.
    const a = (x - CREST.x) / CREST.radius; const r = CREST.radius - y;
    return [CREST.x + Math.sin(a) * r, top + CREST.radius - Math.cos(a) * r];
  };
  const shape = (p: PathText, points: Points, x: number, scale: number, top: number, tilt: number, cx: number) => {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (let i = 0; i < points.length; i += 2) {
      const lx = (points[i]! - cx) * scale, ly = (points[i + 1]! - 50) * scale;
      const [px, py] = over(x + cx * scale + lx * c - ly * s, 50 * scale + lx * s + ly * c, top);
      if (i === 0) p.moveTo(px, py); else p.lineTo(px, py);
    }
    p.closePath();
  };
  const line = (word: string, x: number, top: number, scale: number, gap: number, tilts: readonly number[]) => {
    [...word].forEach((ch, i) => {
      const l = LETTERS[ch]!;
      shape(body, l.outline, x, scale, top, tilts[i]!, l.width / 2);
      for (const hole of l.holes ?? []) shape(body, hole, x, scale, top, tilts[i]!, l.width / 2);
      // Where the gouge bit into the letter's foot: widest at the edge, running out inside.
      const foot = l.foot ?? 0, high = ch === "U" ? 78 : 91;
      for (let k = 0; k < 4; k++) {
        const [gx, gy] = over(x + (foot + 2) * scale, (high - k * 10) * scale, top);
        gouge(cuts, gx, gy, gx + (22 - k * 4 + rng.range(-1.5, 1.5)) * scale, gy - rng.range(2, 5), rng.range(4.4, 5.6) - k * 0.5, 0.6, 0.2);
      }
      x += l.width * scale + gap;
    });
    return x;
  };
  const disc = (p: PathText, cx: number, cy: number, r: number, wobble: number, facets = 19) => {
    for (let i = 0; i < facets; i++) {
      const a = (i / facets) * Math.PI * 2, k = r + rng.range(-wobble, wobble);
      const x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k;
      if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
    }
    p.closePath();
  };

  line("TUMBLE", 14, 14, 1.04, 6, [-0.05, 0.03, -0.015, 0.03, 0.015, 0.07]);
  const row = 132, big = 1.24;
  line("M", -7, row, big, 7, [-0.02]);
  line("N", 411, row, big, 7, [0.03]);

  // The two Os. A thin moon, then a full one.
  const [ax, ay] = over(191, 63, row), [bx, by] = over(332, 63, row);
  disc(dark, ax, ay, 64, 1.1); disc(moons, bx, by, 67, 1.1, 21);
  const limb: [number, number][] = [];
  for (let i = 0; i <= 11; i++) { const a = -1.2 - (i / 11) * (Math.PI * 2 - 2.4); limb.push([Math.cos(a) * 64, Math.sin(a) * 64]); }
  // The inside of the crescent is a flatter curve through the same two horns.
  for (let i = 1; i < 7; i++) { const a = 1.2 - (i / 7) * 2.4; limb.push([Math.cos(a) * -55 + 43 + rng.range(-1, 1), Math.sin(a) * 63]); }
  limb.forEach(([x, y], i) => { if (i === 0) moons.moveTo(ax + x, ay + y); else moons.lineTo(ax + x, ay + y); });
  moons.closePath();
  const sea = (pts: Points) => { for (let i = 0; i < pts.length; i += 2) { const x = bx + pts[i]!, y = by + pts[i + 1]!; if (i === 0) maria.moveTo(x, y); else maria.lineTo(x, y); } maria.closePath(); };
  sea([-36, -30, -16, -42, 4, -36, 8, -22, -6, -12, -14, 2, -30, 4, -42, -8]);
  sea([18, -26, 34, -30, 42, -16, 32, -6, 18, -10]);
  sea([-26, 20, -8, 14, 6, 24, 0, 38, -18, 38]);
  sea([26, 14, 38, 12, 38, 24, 28, 28]);
  // Earthshine: a few cuts following the dark limb of the thin moon.
  for (const [r, from, to] of [[52, -0.75, 0.05], [52, 0.2, 0.85], [40, -0.6, 0.35], [28, -0.35, 0.3]] as const) {
    const m = (from + to) / 2;
    gouge(rays, ax + Math.cos(from) * r, ay + Math.sin(from) * r, ax + Math.cos(to) * r, ay + Math.sin(to) * r, 2.6, -r * (1 - Math.cos((to - from) / 2)) * (m < 9 ? 2 : 1), 0.5);
  }
  return `<svg viewBox="-8 6 544 296" role="img" aria-label="Tumblemoon" xmlns="http://www.w3.org/2000/svg">
<g class="logo-key" stroke-linejoin="bevel"><path d="${body.d}${moons.d}${dark.d}"/><path d="${body.d}${moons.d}${dark.d}" transform="translate(6 7)"/></g>
<g class="logo-second"><path fill-rule="evenodd" d="${body.d}"/><path d="${moons.d}"/></g>
<path class="logo-dark" d="${dark.d}"/><path class="logo-rays" d="${rays.d}"/>
<path class="logo-body" fill-rule="evenodd" d="${body.d}"/><path class="logo-moon" d="${moons.d}"/>
<path class="logo-maria" d="${maria.d}"/><path class="logo-cuts" d="${cuts.d}"/></svg>`;
}

export const logo = (): SVGSVGElement => svg(logoMarkup(), "logo");
