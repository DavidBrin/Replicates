/**
 * The HUD bands (SPEC §8.4): SCORE and HI above the maze; lives, the ink
 * icon, the level or the PWR bar, and the treasure row below it.
 */
import { tuningFor, type GameState } from "@/engine";

import { BONUS_KINDS, drawSprite } from "./atlas";
import { drawText, drawTextRight } from "./font";
import { HUD, INK } from "./palette";
import { rect } from "./pixels";
import { SCREEN_W } from "./scene";

export const HUD_BOTTOM_Y = 256;

/** Daze seconds by level (SPEC §3.11), used only if the tuning table is unavailable. */
const DAZE_SECONDS = [7, 6, 5, 4.5, 4, 3.5, 3, 3, 2.5, 2.5, 2, 2, 1.5, 1.5, 1.5, 1.5, 1];

/** The level's daze length and warning window, in ticks. */
export function dazeTiming(level: number): { ticks: number; warn: number } {
  try {
    const t = tuningFor(level);
    return { ticks: t.dazeTicks, warn: t.dazeWarnTicks };
  } catch {
    const s = DAZE_SECONDS[Math.min(DAZE_SECONDS.length, Math.max(1, level)) - 1] ?? 1;
    const ticks = Math.round(s * 60);
    return { ticks, warn: Math.min(90, Math.floor(ticks / 2)) };
  }
}

/**
 * The treasure row: GameState does not record which treasures were caught,
 * so the row is the level history — the kinds of the last six levels — as
 * the genre's bonus row traditionally is.
 */
export function treasureRow(level: number): (typeof BONUS_KINDS)[number][] {
  const out: (typeof BONUS_KINDS)[number][] = [];
  for (let l = Math.max(1, level - 5); l <= level; l++) {
    out.push(BONUS_KINDS[Math.min(l, BONUS_KINDS.length) - 1] as (typeof BONUS_KINDS)[number]);
  }
  return out;
}

function pad(n: number, width: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(width, " ");
}

export function drawTopHud(ctx: CanvasRenderingContext2D, score: number, hiScore: number): void {
  rect(ctx, 0, 0, SCREEN_W, 16, HUD.band);
  drawText(ctx, "SCORE", 8, 1, HUD.label);
  drawTextRight(ctx, pad(score, 7), 64, 8, HUD.gold);
  drawTextRight(ctx, "HI", SCREEN_W - 8, 1, HUD.label);
  drawTextRight(ctx, pad(Math.max(hiScore, score), 7), SCREEN_W - 8, 8, HUD.gold);
}

export function drawBottomHud(ctx: CanvasRenderingContext2D, state: GameState): void {
  const y = HUD_BOTTOM_Y;
  rect(ctx, 0, y, SCREEN_W, 16, HUD.band);
  const lives = Math.max(0, Math.min(4, state.lives));
  for (let i = 0; i < lives; i++) drawSprite(ctx, { kind: "lifeIcon" }, 4 + i * 9, y + 4);
  drawSprite(ctx, { kind: "inkIcon", palette: state.cat.ink > 0 ? "full" : "spent" }, 4 + 4 * 9 + 3, y + 4);

  if (state.daze.ticksLeft > 0) {
    const { ticks } = dazeTiming(state.level);
    const frac = Math.max(0, Math.min(1, state.daze.ticksLeft / Math.max(1, ticks)));
    const colour = frac > 0.5 ? HUD.powerFull : frac > 0.2 ? HUD.powerHalf : HUD.powerLow;
    drawText(ctx, "PWR", 72, y + 4, HUD.label);
    const bx = 98;
    rect(ctx, bx - 1, y + 4, 34, 7, INK);
    rect(ctx, bx, y + 5, 32, 5, HUD.powerTrack);
    rect(ctx, bx, y + 5, Math.max(1, Math.round(32 * frac)), 5, colour);
  } else {
    drawText(ctx, "L", 84, y + 4, HUD.label);
    drawText(ctx, String(state.level), 96, y + 4, HUD.gold);
  }

  const row = treasureRow(state.level);
  row.forEach((kind, i) => {
    const x = SCREEN_W - 4 - 12 * (row.length - i) - 2;
    drawSprite(ctx, { kind: "treasure", palette: kind }, x, y);
  });
}
