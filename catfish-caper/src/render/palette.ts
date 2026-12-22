/**
 * Every colour the renderer uses (SPEC §8.2, `research/02-visual-style.md`
 * §3.2). This is the only file in the repository that spells a hex: every
 * other render module names a constant from here, or derives a colour with
 * `fadeHex`, which re-snaps its result to the lattice.
 *
 * The rules (`palette.test.ts` enforces them):
 * - every hex sits on the RGB555 lattice: each 8-bit channel is a 5-bit value
 *   bit-replicated, (c5 << 3) | (c5 >> 2) — lane 02's `from5`, which every
 *   colour SPEC §8.2 names uses (its prose formula round(c5·255/31) differs
 *   at four values and is the thing to fix);
 * - a sprite palette is the shared ink plus at most two more colours, so a
 *   sprite shows at most 3 visible colours plus transparent;
 * - the ink is `#181039`, a dark violet, never pure black.
 */
import type { BonusKind, SharkKind, ZoneId } from "@/engine";

/* ------------------------------------------------------------- lattice --- */

/** The 32 legal values of one channel: (v5 << 3) | (v5 >> 2). */
export const LATTICE: readonly number[] = Array.from({ length: 32 }, (_, v5) => (v5 << 3) | (v5 >> 2));

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Snap one 8-bit channel to the nearest lattice value. */
export function snapChannel(c: number): number {
  return LATTICE[Math.max(0, Math.min(31, Math.round((c * 31) / 255)))] as number;
}

export function onLattice(hex: string): boolean {
  if (!/^#[0-9a-f]{6}$/.test(hex)) return false;
  return channels(hex).every((c) => snapChannel(c) === c);
}

/**
 * Step `hex` toward `target` by `step` quarters (0 = unchanged, 4 = target),
 * snapped back onto the lattice. Fades and the level-clear flash use this, so
 * a fade walks through exactly four palette levels (SPEC §8.2).
 */
export function fadeHex(hex: string, target: string, step: number): string {
  const s = Math.max(0, Math.min(4, Math.round(step)));
  const a = channels(hex);
  const b = channels(target);
  const mix = (i: 0 | 1 | 2) => snapChannel(a[i] + ((b[i] - a[i]) * s) / 4);
  return toHex(mix(0), mix(1), mix(2));
}

/* ---------------------------------------------------------- shared ink --- */

/** The outline every sprite shares: dark violet, never pure black. */
export const INK = "#181039";
/** The letterbox and HUD band colour; also the deepest water. */
export const ABYSS = "#081842";
export const WHITE = "#ffffff";

/* --------------------------------------------------------------- zones --- */

/** A zone's wall set, light to dark (SPEC §8.2). `dark` is the wall outline. */
export interface WallSet {
  readonly light: string;
  readonly base: string;
  readonly shade: string;
  readonly dark: string;
}

/** A zone's water set: lane water, mid, caustic light, abyss. */
export interface WaterSet {
  readonly lane: string;
  readonly mid: string;
  readonly caustic: string;
  readonly abyss: string;
}

export const ZONE_ORDER: readonly ZoneId[] = ["shallows", "kelp", "wreck", "trench"];

export const WALLS: Readonly<Record<ZoneId, WallSet>> = {
  shallows: { light: "#ffc6a5", base: "#ef6b7b", shade: "#ad3973", dark: "#4a1042" },
  kelp: { light: "#c6ef94", base: "#52c66b", shade: "#21845a", dark: "#083939" },
  wreck: { light: "#ffefbd", base: "#efc67b", shade: "#b58c52", dark: "#5a3929" },
  trench: { light: "#5ad6c6", base: "#29948c", shade: "#105a5a", dark: "#082929" },
};

const REEF_WATER: WaterSet = { lane: "#08215a", mid: "#103984", caustic: "#296bbd", abyss: "#081842" };

export const WATER: Readonly<Record<ZoneId, WaterSet>> = {
  shallows: REEF_WATER,
  kelp: REEF_WATER,
  wreck: { lane: "#082152", mid: "#10397b", caustic: "#2963b5", abyss: "#081839" },
  trench: { lane: "#081039", mid: "#102163", caustic: "#21529c", abyss: "#080829" },
};

/* ------------------------------------------------------------- sprites --- */

/** A sprite palette: the shared ink plus a base and a light (3 visible colours). */
export interface SpritePalette {
  readonly ink: string;
  readonly base: string;
  readonly light: string;
}

const pal = (base: string, light: string, ink: string = INK): SpritePalette => ({ ink, base, light });

/** Tidbit's two palettes: the tabby body and the fish tail (lane 02 §3.2 OBJ0/OBJ1). */
export const CAT_BODY = pal("#ff9c31", "#ffefc6");
export const CAT_TAIL = pal("#39c6b5", "#b5f7e7");
/**
 * Tidbit's third palette: the pink of her nose, inner ears and blush, and the
 * white shine in her eyes (the mascot and the in-game face share it).
 */
export const CAT_BLUSH = pal("#ff8c9c", "#ffffff");

export const SHARK_PALETTE: Readonly<Record<SharkKind, SpritePalette>> = {
  hunter: pal("#8c9cc6", "#f7f7ff"),
  ambusher: pal("#a56bde", "#efd6ff"),
  pincer: pal("#c66339", "#ffdebd"),
  shy: pal("#84c673", "#e7ffce"),
};

/** Dazed sharks: seafoam with spiral eyes (D19), not periwinkle-to-white. */
export const DAZED = pal("#9cdec6", "#f7fff7");

export const CATNIP = pal("#4ade73", "#d6ffce");

/** The krill crumb: light, shade and a glint. */
export const KRILL = { light: "#ffceb5", shade: "#ff8c73", glint: "#fff7e7" } as const;

/**
 * The bubble that carries the treasure and the shark's trip home: no ink,
 * like water (lane 02 §3.2 OBJ9). `ink` here is the bubble's rim.
 */
export const BUBBLE = pal("#e7f7ff", "#ffffff", "#7bbdef");

export const TREASURE_PALETTE: Readonly<Record<BonusKind, SpritePalette>> = {
  shell: pal("#ff9cad", "#ffe7ef"),
  starfish: pal("#ffc631", "#ffef9c"),
  sandDollar: pal("#e7ce9c", "#fff7de"),
  seahorse: pal("#ffce42", "#fff7b5"),
  crab: pal("#ef4a4a", "#ffbdad"),
  puffer: pal("#c6d65a", "#f7ffce"),
  anchor: pal("#8494a5", "#d6e7f7"),
  goldfish: pal("#ff7b29", "#ffd69c"),
  crown: pal("#ffd631", "#ffffbd"),
  trident: pal("#42d6ff", "#d6f7ff"),
};

/**
 * The ink cloud: ink dither plus a violet murk pixel, so the cloud shows on
 * every zone's water — the trench's lane is nearly ink itself.
 */
export const INK_MURK = "#5a4a8c";

/** HUD icons. */
export const ICON_INK = pal("#5a73b5", "#b5c6ef");
export const ICON_SPENT = pal("#5a6384", "#9ca5bd");

/** The emote speech bubble: ink rim, paper fill, and a red mark for ! and ♥. */
export const EMOTE = pal("#fff7de", "#ef4a4a");

/** The menu cursor fish: ink body outline, border-blue fill, paper eye. */
export const CURSOR = pal("#5a73b5", "#fff7de");

/* ------------------------------------------------------------------ UI --- */

/** The text box (SPEC §8.5): paper, and a three-step border from outside in. */
export const UI = {
  paper: "#fff7de",
  border1: "#101039",
  border2: "#5a73b5",
  border3: "#b5c6ef",
  text: "#101039",
  dimText: "#5a73b5",
} as const;

/** The HUD bands (lane 02 BG7). */
export const HUD = {
  band: "#081842",
  text: "#fff7de",
  gold: "#ffd64a",
  label: "#39c6b5",
  powerFull: "#4ade73",
  powerHalf: "#ffd64a",
  powerLow: "#ef6b7b",
  powerTrack: "#103984",
} as const;

/** The den door: a 2-px bar in UI teal (SPEC §8.3). */
export const DOOR = "#39c6b5";

/** The sea surface band on the title (lane 02 BG6). */
export const SURFACE = { foam: "#e7ffff", light: "#8cd6ef", mid: "#3994d6", deep: "#185aa5" } as const;

/** The seabed on the title and story scenes (lane 02 BG2). */
export const SAND = { light: "#ffefbd", base: "#efc67b", shade: "#b58c52", dark: "#5a3929" } as const;

/** The logo: coral and cream with an ink outline (SPEC §7.1). */
export const LOGO = {
  coral: "#ef6b7b",
  coralShade: "#ad3973",
  cream: "#fff7de",
  creamShade: "#ffc6a5",
  outline: INK,
} as const;

/** Current chevrons: a pale streak in the lane. */
export const CURRENT = "#8cd6ef";

/** The score popup and other light-on-water text. */
export const POPUP = { text: "#fff7de", shadow: INK, gold: "#ffd64a" } as const;
