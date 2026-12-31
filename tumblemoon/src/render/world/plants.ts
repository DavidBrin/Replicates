import type { Rng } from "../../engine/prng.ts";
import { hash, LEAF, LENS, LIMB, ribbon, bow, lerp, poly, type Point } from "./knife.ts";

/** The inks a standing thing is printed in, back to front. `dark` also gets a moonlit edge. */
export const LAYERS = ["pale", "dark", "ground", "cut", "flower", "line"] as const;
export type Layer = (typeof LAYERS)[number];
export type Plates = Record<Layer, Path2D>;
export const newPlates = (): Plates => ({ pale: new Path2D(), dark: new Path2D(), ground: new Path2D(), cut: new Path2D(), flower: new Path2D(), line: new Path2D() });

/** Where a thing stands, and how much it trembles from one frame of the boil to the next. */
export interface Stand { plates: Plates; x: number; y: number; scale: number; flip: boolean; /** Radians, for what lies along the slope. */ turn: number; tremble: number; seed: number; frame: number }

type Shape = (s: Stand, rng: Rng) => void;

/** A path that moves, scales and shakes what is drawn into it; things are cut around their own foot. */
function place(s: Stand, layer: Layer): Pick<Path2D, "moveTo" | "lineTo" | "quadraticCurveTo" | "bezierCurveTo" | "closePath"> {
  const p = s.plates[layer]; const kx = s.flip ? -s.scale : s.scale; let n = s.frame * 9973 + s.seed;
  const shake = (y: number) => (s.tremble === 0 ? 0 : (hash(n++, 5) - 0.5) * 2 * s.tremble * Math.min(1, Math.max(0, -y / 40)));
  const cos = Math.cos(s.turn), sin = Math.sin(s.turn);
  const X = (x: number, y: number) => s.x + x * kx * cos - y * s.scale * sin + shake(y), Y = (x: number, y: number) => s.y + x * kx * sin + y * s.scale * cos + shake(y) * 0.6;
  return {
    moveTo: (x, y) => { p.moveTo(X(x, y), Y(x, y)); }, lineTo: (x, y) => { p.lineTo(X(x, y), Y(x, y)); },
    quadraticCurveTo: (a, b, x, y) => { p.quadraticCurveTo(X(a, b), Y(a, b), X(x, y), Y(x, y)); },
    bezierCurveTo: (a, b, c, d, x, y) => { p.bezierCurveTo(X(a, b), Y(a, b), X(c, d), Y(c, d), X(x, y), Y(x, y)); },
    closePath: () => { p.closePath(); },
  };
}

/** A leaf that leaves its root one way and turns up toward the light. */
function leaf(x: number, y: number, a: number, len: number, curl: number): Point[] {
  const mx = x + Math.cos(a) * len * 0.55, my = y + Math.sin(a) * len * 0.55;
  return bow(x, y, mx, my, mx + Math.cos(a) * len * 0.42 * (1 - curl), my + Math.sin(a) * len * 0.42 - len * 0.34 * curl, 5);
}

function aloeCrown(s: Stand, rng: Rng, y: number, size: number, width: number, count: number): void {
  const dark = place(s, "dark"), cut = place(s, "cut");
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1); const a = lerp(-Math.PI - 0.42, 0.42, t) + rng.range(-0.06, 0.06);
    const up = Math.sin(-a); const len = size * lerp(1, 0.8, Math.max(0, up)) * rng.range(0.92, 1.08);
    const spine = leaf(0, y, a, len, 0.35 + 0.4 * (1 - Math.abs(up)));
    ribbon(dark, spine, width, LEAF);
    if (Math.cos(a) > -0.45) ribbon(cut, spine.slice(1).map(([px, py]) => [px + width * 0.1, py - width * 0.08]), width * 0.34, LENS);
  }
}

const aloe: Shape = (s, rng) => {
  const dark = place(s, "dark"), cut = place(s, "cut"), flower = place(s, "flower"), line = place(s, "line");
  const h = rng.range(66, 84);
  ribbon(dark, [[0, 14], [1.5, -h * 0.4], [0, -h]], 15, () => 1);
  // The skirt of dead leaves that makes a tall aloe a tall aloe.
  for (let row = 0; row < 5; row++) for (const side of [-1, 1]) {
    const y = -h + 6 + row * h * 0.15;
    ribbon(dark, bow(side * 2, y - 8, side * (13 - row), y, side * (11 - row * 1.1), y + 17, 4), 9, LEAF);
  }
  for (let row = 0; row < 3; row++) ribbon(cut, [[4, -h + 18 + row * 15], [6, -h + 24 + row * 15], [5.5, -h + 33 + row * 15]], 3, LENS);
  // Candelabra first, so the leaves stand in front of its foot.
  const arms = [[-25, 46], [-9, 62], [9, 70], [26, 50]] as const;
  for (const [ax, ah] of arms) {
    const top = -h - ah * rng.range(0.94, 1.06);
    ribbon(dark, bow(0, -h - 4, ax, -h - 10, ax, top + 14, 5), 4, () => 1);
    ribbon(flower, [[ax, top + 26], [ax, top + 17], [ax, top + 4], [ax, top - 12]], 12, (t) => (t < 0.1 ? 0.55 : Math.pow(1 - t, 0.55)));
    ribbon(line, [[ax - 4, top + 17], [ax + 0.5, top + 14]], 1.8, () => 1); ribbon(line, [[ax - 3.4, top + 8], [ax + 0.5, top + 5]], 1.8, () => 1);
  }
  aloeCrown(s, rng, -h, 50, 12, 13);
};

const aloeSmall: Shape = (s, rng) => {
  const dark = place(s, "dark"), flower = place(s, "flower");
  if (rng.chance(0.6)) {
    ribbon(dark, [[0, -4], [2, -18], [3, -28]], 2.6, () => 1);
    ribbon(flower, [[3, -21], [3, -27], [3.5, -39]], 7.5, (t) => (t < 0.1 ? 0.6 : Math.pow(1 - t, 0.55)));
  }
  aloeCrown(s, rng, 0, 27, 7.5, 9);
};

function proteaHead(s: Stand, rng: Rng, x: number, y: number, lean: number, size: number): void {
  const pale = place(s, "cut"), flower = place(s, "flower"), line = place(s, "line"), dark = place(s, "dark");
  const petals = 9;
  // A cup of dark sepals, then pointed bracts standing open round a gold dome.
  poly(dark, [[x - size * 0.34, y - size * 0.1], [x, y + size * 0.16], [x + size * 0.34, y - size * 0.1], [x + size * 0.2, y - size * 0.4], [x - size * 0.2, y - size * 0.4]]);
  const order = [0, 8, 1, 7, 2, 6, 3, 5, 4];
  for (const i of order) {
    const a = -Math.PI / 2 + lean + lerp(-1.12, 1.12, i / (petals - 1)); const len = size * (1 - Math.abs(i - 4) * 0.035) * rng.range(0.95, 1.05);
    const bx = x + Math.cos(a) * size * 0.08, by = y + Math.sin(a) * size * 0.08;
    ribbon(pale, [[bx, by], [bx + Math.cos(a) * len * 0.35, by + Math.sin(a) * len * 0.35], [bx + Math.cos(a) * len * 0.7, by + Math.sin(a) * len * 0.7], [bx + Math.cos(a) * len, by + Math.sin(a) * len]], size * 0.25, (t) => (t < 0.5 ? 0.6 + t * 0.8 : 2 - 2 * t));
    if (i > 0) { const b = a - 0.14; ribbon(line, [[x + Math.cos(b) * size * 0.34, y + Math.sin(b) * size * 0.34], [x + Math.cos(b) * size * 0.6, y + Math.sin(b) * size * 0.6], [x + Math.cos(b) * size * 0.8, y + Math.sin(b) * size * 0.8]], size * 0.055, LENS); }
  }
  const dx = Math.sin(lean) * size * 0.34, dy = -Math.cos(lean) * size * 0.34; const dome: Point[] = [];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; dome.push([x + dx + Math.cos(a) * size * 0.25, y + dy + Math.sin(a) * size * 0.29]); }
  poly(flower, dome);
}

const protea: Shape = (s, rng) => {
  const dark = place(s, "dark"), cut = place(s, "cut");
  const stems = [[-34, -62, -0.5, 27], [31, -72, 0.42, 29], [-3, -100, -0.06, 36]] as const;
  for (const [tx, ty, lean, size] of stems) {
    const spine = bow(tx * 0.12, 12, tx * 0.3, ty * 0.6, tx, ty, 7); ribbon(dark, spine, 5.5, LIMB);
    // Broad leaves, few enough to count, all reaching up.
    for (let i = 1; i < 7; i++) {
      const side = i % 2 === 0 ? 1 : -1; const [px, py] = spine[i]!; const a = -Math.PI / 2 + lean * 0.4 + side * rng.range(0.6, 0.82), len = rng.range(27, 34) * (1 - i * 0.045);
      const l = leaf(px, py, a, len, 0.3);
      ribbon(dark, l, 12.5, (t) => Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * t)), 0.7));
      if (side > 0) ribbon(cut, l.slice(1), 3.2, LENS);
    }
    proteaHead(s, rng, tx, ty, lean, size);
  }
};

const proteaSmall: Shape = (s, rng) => {
  const dark = place(s, "dark");
  ribbon(dark, [[0, 6], [1, -8], [0, -17]], 3.6, () => 1);
  for (const side of [-1, 1]) for (const y of [-2, -9]) ribbon(dark, [[0, y], [side * 7, y - 6], [side * 12, y - 13]], 6, (t) => (t === 0 ? 0.3 : t === 1 ? 0 : 1));
  proteaHead(s, rng, 0, -17, rng.range(-0.15, 0.15), 21);
};

function boulder(s: Stand, rng: Rng, x: number, y: number, w: number, h: number, tilt: number): void {
  const dark = place(s, "dark"), cut = place(s, "cut"); const n = 13; const pts: Point[] = [];
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  // Between a circle and a box: granite rounds at the corners and stays flat between them.
  const at = (a: number, k: number): Point => {
    const c = Math.cos(a), d = Math.sin(a); const px = Math.sign(c) * Math.pow(Math.abs(c), 0.72) * w * 0.5 * k, py = Math.sign(d) * Math.pow(Math.abs(d), 0.72) * h * 0.5 * k;
    return [x + px * cos - py * sin, y + px * sin + py * cos];
  };
  for (let i = 0; i < n; i++) pts.push(at((i / n) * Math.PI * 2 + 0.1, rng.range(0.95, 1.04)));
  poly(dark, pts);
  // Light falls from the upper right; the cuts wrap round the stone and stop short of its shaded side.
  for (let i = 0; i < 3; i++) {
    const k = 0.84 - i * 0.21, a0 = -1.62 + i * 0.12, a1 = 0.18 - i * 0.26; const arc: Point[] = [];
    for (let j = 0; j <= 7; j++) arc.push(at(lerp(a0, a1, j / 7), k));
    ribbon(cut, arc, Math.min(w, h) * (0.13 - i * 0.025), LENS, rng);
  }
}

const koppie: Shape = (s, rng) => {
  boulder(s, rng, -40, -14, 66, 52, 0.08); boulder(s, rng, 36, -18, 82, 64, -0.06);
  boulder(s, rng, -8, -66, 78, 46, 0.1);
  if (rng.chance(0.75)) boulder(s, rng, 4, -112, 50, 47, -0.24);
};
const koppieSmall: Shape = (s, rng) => { boulder(s, rng, -12, -7, 46, 32, 0.1); boulder(s, rng, 21, -3, 32, 25, -0.1); if (rng.chance(0.5)) boulder(s, rng, 5, -26, 27, 15, 0.12); };

/** A flat pad of leaves: close to level below, bumpy on top, drawn out to a point at both ends. */
function pad(s: Stand, rng: Rng, x: number, y: number, w: number, h: number): void {
  const pts: Point[] = []; const n = Math.max(7, Math.round(w / 8));
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x + (t - 0.5) * w, y - h * (0.16 + 0.84 * Math.pow(Math.sin(Math.PI * t), 0.6)) + (i % 2 ? h * 0.09 : 0) + rng.range(-0.7, 0.7)]); }
  for (let i = 1; i < 7; i++) { const t = 1 - i / 7; pts.push([x + (t - 0.5) * w, y + h * 0.2 * Math.sin(Math.PI * t) * (i % 2 ? 1 : 0.35)]); }
  poly(place(s, "dark"), pts);
  const cut = place(s, "cut"); const lanes = h > 17 ? 3 : 1;
  for (let i = 0; i < lanes; i++) {
    const y0 = y - h * (0.76 - i * 0.24), from = x - w * (0.04 - i * 0.05) + rng.range(-5, 5), len = w * (0.32 - i * 0.05) * rng.range(0.85, 1.1);
    ribbon(cut, bow(from, y0 - 1, from + len * 0.5, y0 - 2, from + len, y0 + h * 0.14, 5), Math.min(4.8, h * 0.19), LENS, rng);
  }
}

const acacia: Shape = (s, rng) => {
  const dark = place(s, "dark"); const h = rng.range(104, 122);
  ribbon(dark, bow(0, 14, 3, -h * 0.3, -3, -h * 0.46, 5), 10, (t) => 1.25 - 0.4 * t);
  for (const [tx, w] of [[-56, 5], [-22, 5.5], [24, 6], [62, 5]] as const) ribbon(dark, bow(-3, -h * 0.42, tx * 0.45, -h * 0.72, tx, -h + 4, 6), w, LIMB);
  pad(s, rng, -46, -h + 3, 100, 20); pad(s, rng, 48, -h + 1, 112, 22); pad(s, rng, 0, -h - 11, 122, 25);
};

const baobab: Shape = (s, rng) => {
  const dark = place(s, "dark"), cut = place(s, "cut"); const h = 92;
  poly(dark, [[-46, 14], [-37, -6], [-33, -34], [-29, -64], [-31, -h], [-14, -h - 8], [6, -h - 5], [24, -h - 9], [31, -h + 4], [29, -62], [34, -32], [39, -5], [50, 14]]);
  const arm = (x0: number, y0: number, a: number, len: number, w: number, depth: number) => {
    const bend = rng.range(-0.3, 0.3); const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    ribbon(dark, bow(x0, y0, x0 + Math.cos(a + bend) * len * 0.55, y0 + Math.sin(a + bend) * len * 0.55, x1, y1, 4), w, (t) => 1 - 0.6 * t);
    if (depth === 0) return;
    const turn = rng.range(0.42, 0.62);
    arm(x1, y1, a - turn, len * 0.6, w * 0.5, depth - 1); arm(x1, y1, a + turn * 0.85, len * 0.56, w * 0.5, depth - 1);
    if (depth === 2) arm(lerp(x0, x1, 0.6), lerp(y0, y1, 0.6), a + (Math.cos(a) > 0 ? -0.95 : 0.95), len * 0.42, w * 0.4, 0);
  };
  // Stubby arms like roots: the tree that was planted upside down.
  arm(-27, -h + 8, -2.72, 36, 17, 2); arm(-13, -h - 2, -2.02, 33, 15, 2); arm(8, -h, -1.4, 37, 16, 2); arm(25, -h + 4, -0.52, 38, 17, 2);
  for (const [x, y0, y1, w] of [[27, -70, -14, 6], [16, -84, -36, 5], [6, -58, -8, 4.4], [32, -26, 6, 4.4]] as const)
    ribbon(cut, bow(x - 3, y0, x - 6, (y0 + y1) / 2, x + 4, y1, 6), w, LENS, rng);
};

/** One plate of salt crust lying on the slope, heaved up where it met the next. */
const crust: Shape = (s, rng) => {
  const ground = place(s, "ground"), dark = place(s, "dark"); const w = rng.range(17, 21), tip = rng.range(7, 13);
  poly(dark, [[0, 7], [w - 2, -tip + 1], [w + 1.5, -tip + 2], [w * 0.92, 7]]);
  poly(ground, [[-w, 6], [-w * 0.1, -tip * 0.45 - 1], [w, -tip - 3], [w + 2, -tip + 0.6], [w * 0.24, 1.5], [0, 7]]);
};

const fever: Shape = (s, rng) => {
  const bark = place(s, "pale"), line = place(s, "line"); const h = rng.range(118, 140);
  const limbs = [bow(-3, -h * 0.24, -20, -h * 0.55, -36, -h * 0.86, 6), bow(1, -h * 0.3, 8, -h * 0.66, 2, -h * 1.02, 6), bow(3, -h * 0.26, 26, -h * 0.52, 44, -h * 0.8, 6)];
  ribbon(bark, bow(1, 14, -3, -h * 0.12, 0, -h * 0.36, 4), 13, (t) => 1.2 - 0.35 * t);
  for (const l of limbs) ribbon(bark, l, 8.5, LIMB);
  // Shade down the left of every limb keeps the pale bark round.
  ribbon(line, bow(-4, 10, -8, -h * 0.12, -5, -h * 0.3, 4), 4, LENS);
  for (const l of limbs) ribbon(line, l.slice(1, 6).map(([x, y]) => [x - 2, y]), 2.6, LENS);
  pad(s, rng, -44, -h * 0.84, 66, 27); pad(s, rng, 50, -h * 0.78, 72, 27); pad(s, rng, 0, -h * 0.99, 84, 32); pad(s, rng, 26, -h * 1.17, 58, 24);
};
const feverSmall: Shape = (s, rng) => {
  const bark = place(s, "pale");
  ribbon(bark, [[0, 6], [-1, -8], [1, -20]], 4, () => 1); ribbon(bark, [[0, -9], [8, -17], [11, -22]], 3, () => 1);
  pad(s, rng, -3, -19, 28, 15); pad(s, rng, 11, -22, 22, 12);
};

function columns(s: Stand, rng: Rng, heights: readonly number[], w: number): void {
  const dark = place(s, "dark"), cut = place(s, "cut"); let x = (-heights.length * w) / 2;
  for (const base of heights) {
    const h = base * rng.range(0.94, 1.06), r = w * 0.5, cx = x + r, rise = w * 0.2;
    poly(dark, [[x, 90], [x, -h], [x + w * 0.27, -h - rise], [x + w * 0.74, -h - rise], [x + w, -h], [x + w, 90]]);
    // The six-sided top catches the moon; one long cut finds the edge between two faces.
    poly(cut, [[x + w * 0.1, -h + 0.5], [x + w * 0.3, -h - rise * 0.72], [x + w * 0.72, -h - rise * 0.72], [x + w * 0.9, -h + 0.5], [x + w * 0.7, -h + rise * 0.85], [x + w * 0.3, -h + rise * 0.85]]);
    if (h > 14) ribbon(cut, [[cx + w * 0.26, -h + rise + 4], [cx + w * 0.28, -h * 0.6], [cx + w * 0.24, -h * rng.range(0.1, 0.35)]], w * 0.17, LENS);
    x += w;
  }
}
const basalt: Shape = (s, rng) => { columns(s, rng, rng.pick([[18, 40, 72, 104, 118, 90, 62, 34], [30, 58, 96, 84, 122, 76, 44, 20], [22, 34, 66, 92, 88, 110, 58, 30, 14]]), 19); };
const basaltSmall: Shape = (s, rng) => { columns(s, rng, rng.pick([[10, 24, 31, 16], [16, 30, 22], [8, 20, 28, 24, 11]]), 12.5); };

/** Sea pinks, or any small round flower on a wire. */
const thrift: Shape = (s, rng) => {
  const dark = place(s, "dark"), flower = place(s, "flower");
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 6, h = rng.range(15, 27); ribbon(dark, bow(x * 0.3, 4, x * 0.5, -h * 0.6, x, -h, 3), 2.2, () => 1);
    const head: Point[] = []; for (let j = 0; j < 7; j++) { const a = (j / 7) * Math.PI * 2; head.push([x + Math.cos(a) * 4.4, -h - 2 + Math.sin(a) * 3.8]); } poly(flower, head);
  }
};

/** Stands at the top of every long slide: water ahead. */
export const signpost: Shape = (s) => {
  const dark = place(s, "dark"), board = place(s, "flower"), line = place(s, "line");
  ribbon(dark, [[-1, 14], [0, -40], [1, -92]], 8, () => 1);
  poly(dark, [[-31, -87], [29, -90], [49, -70], [30, -49], [-30, -51]]);
  poly(board, [[-26, -82.5], [27, -85], [42.5, -70], [28, -54], [-25.5, -55.5]]);
  for (const y of [-75, -64]) ribbon(line, Array.from({ length: 13 }, (_, i): Point => [-19 + i * 4, y + Math.sin(i * 1.05) * 3]), 3.4, LENS);
};

/** What grows where. `large` stands on crests and level ground, `small` (under 40 units) anywhere. */
export interface Flora { large: readonly Shape[]; small: readonly Shape[]; share: number; rock: ReadonlySet<Shape>; lies: ReadonlySet<Shape>; reach: number; /** Half of the width of the foot: wide things are set deeper into a slope. */ foot: number }
const rock: ReadonlySet<Shape> = new Set([koppie, koppieSmall, crust, basalt, basaltSmall]);
const lies: ReadonlySet<Shape> = new Set([crust]);
export const FLORA: readonly Flora[] = [
  { large: [aloe], small: [aloeSmall], share: 1, rock, lies, reach: 40, foot: 0 },
  { large: [protea], small: [proteaSmall], share: 1, rock, lies, reach: 40, foot: 10 },
  { large: [koppie, acacia, koppie, acacia], small: [koppieSmall], share: 1, rock, lies, reach: 90, foot: 62 },
  { large: [baobab], small: [crust], share: 0.4, rock, lies, reach: 60, foot: 40 },
  { large: [fever], small: [feverSmall], share: 1, rock, lies, reach: 70, foot: 0 },
  { large: [basalt], small: [basaltSmall, thrift, thrift], share: 0.85, rock, lies, reach: 70, foot: 20 },
];
export type { Shape };
