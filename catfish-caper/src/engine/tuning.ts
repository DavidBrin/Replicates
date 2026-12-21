/**
 * tuningFor — the difficulty table (SPEC §3.11) — and `RULES`, every fixed
 * number the rules in SPEC §3 name. Every number the engine plays by lives in
 * this file (D5), so a playtest retunes the game here without touching a rule.
 * None of these numbers come from the arcade's tables (D1): they are ours.
 */
import { TICKS_PER_SECOND, type BonusKind, type LevelTuning, type SharkKind } from "./types";

/** The fixed numbers of SPEC §3: units are ticks, units (1/480 tile) and % of BASE. */
export const RULES = {
  /** BASE speed in units per tick (SPEC §3.1): 8 tiles/s. */
  baseUnitsPerTick: 64,

  /* the cat (§3.2) */
  /** A buffered turn lives 0.4 s. */
  wantTicks: 24,
  /** The cornering window: 0.2 tile either side of the tile centre. */
  cornerWindow: 96,
  crumbPoints: 10,
  catnipPoints: 50,
  crumbPause: 1,
  catnipPause: 3,

  /* collisions (§3.3) */
  /** A dazed shark this close (0.75 tile) is eaten. */
  eatRadius: 360,
  /** A dangerous shark this close (0.55 tile) catches the cat. */
  catchRadius: 264,
  /** The cat collects the bubble treasure this close (0.75 tile). */
  bonusRadius: 360,

  /* currents (§3.1), as percentages so the arithmetic stays integral */
  currentWithPercent: 125,
  currentAgainstPercent: 75,

  /* shark targeting (§3.4) */
  ambusherLead: 3,
  /** The Pincer's reflection scale, 1.25, as a fraction. */
  pincerScaleNum: 5,
  pincerScaleDen: 4,
  /** Nub turns tail inside this many tiles (Euclidean) of the cat. */
  shyRadius: 6,
  /** The fin-flick before a wave reversal: 0.25 s. */
  flickTicks: 15,

  /* daze (§3.6) */
  chainPoints: [100, 200, 400, 800] as readonly number[],
  sweepBonus: 1000,
  reviveTicks: 60,

  /* ink and the bubble treasure (§3.7) */
  inkTicks: 180,
  /** A cloud covers path tiles within this Manhattan distance of its tile. */
  inkReach: 2,
  bonusSpeed: 40,
  bonusTicks: 600,
  /** The treasure appears when this percentage of the level's crumbs is eaten. */
  bonusAtPercent: [30, 70] as readonly number[],

  /* the den (§3.8) */
  leaveSpeed: 50,
  graceTicks: 30,
  holdTicks: 90,
  /** After a death, the global crumb count that releases each shark. */
  globalRelease: { hunter: 0, ambusher: 5, pincer: 12, shy: 24 } as Readonly<Record<SharkKind, number>>,

  /* phases (§3.13) */
  readyTicks: 150,
  readyAfterDeathTicks: 90,
  caughtTicks: 45,
  faintTicks: 90,

  /* scores and lives (§3.11) */
  clearBonusBase: 500,
  clearBonusPerLife: 100,
  startLives: 3,
  maxLives: 5,
  extraLifeFirst: 10_000,
  extraLifeSecond: 40_000,
  extraLifeEvery: 40_000,

  /* the autopilot (§3.12) */
  autopilotDangerReach: 2,
  autopilotDazedChase: 8,
  autopilotDazedMinTicks: 120,
  autopilotCatnipPanic: 6,
} as const;

interface SpeedRow {
  readonly from: number;
  readonly cat: number;
  readonly catDaze: number;
  readonly shark: number;
  readonly dazed: number;
  readonly slow: number;
  readonly returning: number;
}

/** SPEC §3.11's speed table, % of BASE; each row holds from its level up. */
const SPEEDS: readonly SpeedRow[] = [
  { from: 1, cat: 90, catDaze: 95, shark: 82, dazed: 50, slow: 48, returning: 150 },
  { from: 2, cat: 95, catDaze: 100, shark: 88, dazed: 54, slow: 52, returning: 150 },
  { from: 5, cat: 100, catDaze: 100, shark: 94, dazed: 58, slow: 55, returning: 150 },
  { from: 13, cat: 100, catDaze: 100, shark: 97, dazed: 58, slow: 55, returning: 150 },
];

/** Daze length in seconds for levels 1..17; level 17 and later keep the last (D6). */
const DAZE_SECONDS: readonly number[] = [7, 6, 5, 4.5, 4, 3.5, 3, 3, 2.5, 2.5, 2, 2, 1.5, 1.5, 1.5, 1.5, 1];

/** Patrol, hunt, patrol, … in seconds; the last two loop forever (D7). */
const WAVE_SECONDS: readonly { readonly from: number; readonly waves: readonly number[] }[] = [
  { from: 1, waves: [6, 18, 6, 18, 4, 20, 3, 40, 2] },
  { from: 2, waves: [5, 20, 5, 20, 3, 25, 2, 40, 2] },
  { from: 5, waves: [4, 22, 4, 22, 3, 30, 2, 40, 2] },
];

/** Personal release limits for Mallet, Jag and Nub, by level; level 4 and later keep the last. */
const RELEASE_DOTS: readonly (readonly [number, number, number])[] = [
  [0, 15, 30],
  [0, 8, 18],
  [0, 0, 8],
  [0, 0, 0],
];

const BONUS_KINDS: readonly BonusKind[] = [
  "shell",
  "starfish",
  "sandDollar",
  "seahorse",
  "crab",
  "puffer",
  "anchor",
  "goldfish",
  "crown",
  "trident",
];

const BONUS_POINTS: readonly number[] = [100, 200, 400, 600, 800, 1200, 1600, 2400, 3200, 5000];

function rowFor<T extends { readonly from: number }>(rows: readonly T[], level: number): T {
  let found = rows[0] as T;
  for (const row of rows) if (level >= row.from) found = row;
  return found;
}

function byLevel<T>(list: readonly T[], level: number): T {
  return list[Math.min(level, list.length) - 1] as T;
}

/** The difficulty of `level` (1-based; anything below 1 reads as level 1). Total and pure. */
export function tuningFor(level: number): LevelTuning {
  const l = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  const speeds = rowFor(SPEEDS, l);
  const dazeTicks = Math.round(byLevel(DAZE_SECONDS, l) * TICKS_PER_SECOND);
  return {
    level: l,
    catSpeed: speeds.cat,
    catDazeSpeed: speeds.catDaze,
    sharkSpeed: speeds.shark,
    sharkDazedSpeed: speeds.dazed,
    sharkSlowSpeed: speeds.slow,
    sharkReturnSpeed: speeds.returning,
    frenzy1Speed: speeds.cat,
    // round(1.05 × cat speed), in integers so 94.5 cannot become 94.49999.
    frenzy2Speed: Math.round((speeds.cat * 105) / 100),
    frenzyFraction: Math.min(25, 10 + 2 * (l - 1)) / 100,
    dazeTicks,
    dazeWarnTicks: Math.min(90, Math.floor(dazeTicks / 2)),
    waves: rowFor(WAVE_SECONDS, l).waves.map((s) => s * TICKS_PER_SECOND),
    releaseDots: byLevel(RELEASE_DOTS, l),
    idleReleaseTicks: l >= 5 ? 180 : 240,
    bonusKind: byLevel(BONUS_KINDS, l),
    bonusPoints: byLevel(BONUS_POINTS, l),
  };
}

/** Frenzy stage thresholds in crumbs left (SPEC §3.5), computed in integers. */
export function frenzyThresholds(crumbsTotal: number, tuning: LevelTuning): { stage1: number; stage2: number } {
  const percent = Math.round(tuning.frenzyFraction * 100);
  const stage1 = Math.ceil((crumbsTotal * percent) / 100);
  return { stage1, stage2: Math.ceil(stage1 / 2) };
}

/** The score at which the `n`th extra life (0-based) is paid: 10k, 40k, 80k, 120k, … */
export function extraLifeThreshold(n: number): number {
  if (n <= 0) return RULES.extraLifeFirst;
  if (n === 1) return RULES.extraLifeSecond;
  return RULES.extraLifeSecond + (n - 1) * RULES.extraLifeEvery;
}
