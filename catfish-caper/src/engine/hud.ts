/**
 * hud — the read-only HUD summary (SPEC §7, §8.4).
 */
import { tuningFor } from "./tuning";
import type { GameState, Hud } from "./types";

export function hud(state: GameState): Hud {
  const dazed = state.daze.ticksLeft > 0;
  return {
    score: state.score,
    lives: state.lives,
    level: state.level,
    ink: state.cat.ink,
    crumbsLeft: state.crumbsLeft,
    dazed,
    dazeFlashing: dazed && state.daze.ticksLeft <= tuningFor(state.level).dazeWarnTicks,
  };
}
