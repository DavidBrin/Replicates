/**
 * Cosmetic effects (SPEC §8.6): spawned by the runner from a tick's engine
 * events and aged once per simulation tick. They never enter `GameState`, so
 * nothing the rules decide can depend on one, and a paused game freezes them
 * along with everything else (the runner only ages them on a tick that
 * stepped the engine).
 *
 * Positions follow the render contract: `points` and `inkPuff` name a tile,
 * `bubbles` and `splash` a point in engine units (a tile centre), and an
 * `emote` names the actor it follows.
 */
import { tileCentre, tileOf, type GameEvent, type GameState } from "@/engine";
import type { Effect } from "@/render/scene";

/** How long each kind lives, in ticks. */
export const EFFECT_TICKS: Readonly<Record<Effect["kind"], number>> = {
  /** SPEC §8.6: rises 1 px every 2 ticks for 45 ticks. */
  points: 45,
  bubbles: 30,
  splash: 20,
  inkPuff: 24,
  /** SPEC §8.6: "!" over each shark for 30 ticks. */
  emote: 30,
};

/** A runaway event storm cannot grow the list without bound. */
export const MAX_EFFECTS = 32;

/**
 * The effects one tick's events call for, given the state after the tick.
 * `seed` varies the bubble bursts deterministically (the runner passes a
 * running counter), so the renderer's scatter never needs `Math.random`.
 */
export function effectsFor(events: readonly GameEvent[], state: GameState, seed: number): Effect[] {
  const out: Effect[] = [];
  const catTile = tileOf(state.cat.pos);
  for (const event of events) {
    switch (event.type) {
      case "catnipEaten":
        out.push({ kind: "splash", at: tileCentre(event.tile), age: 0 });
        break;
      case "sharkEaten":
        out.push({ kind: "points", at: event.at, points: event.points, age: 0 });
        out.push({ kind: "bubbles", at: tileCentre(event.at), age: 0, seed: seed + out.length });
        break;
      case "sweep":
        out.push({ kind: "points", at: catTile, points: event.points, age: 0 });
        break;
      case "bonusEaten":
        out.push({ kind: "points", at: event.at, points: event.points, age: 0 });
        out.push({ kind: "emote", actor: "cat", glyph: "♥", age: 0 });
        break;
      case "inkReleased":
        out.push({ kind: "inkPuff", at: event.tile, age: 0 });
        break;
      case "levelCleared":
        if (event.bonus > 0) out.push({ kind: "points", at: catTile, points: event.bonus, age: 0 });
        break;
      case "waveChanged": {
        const glyph = event.mode === "hunt" ? "!" : "?";
        for (const shark of state.sharks) {
          if (shark.status === "active") out.push({ kind: "emote", actor: shark.kind, glyph, age: 0 });
        }
        break;
      }
      default:
        break;
    }
  }
  return out;
}

/** One tick older; anything past its lifetime is dropped. */
export function ageEffects(effects: readonly Effect[]): Effect[] {
  const out: Effect[] = [];
  for (const effect of effects) {
    const age = effect.age + 1;
    if (age < EFFECT_TICKS[effect.kind]) out.push({ ...effect, age });
  }
  return out;
}

/**
 * The effects after a tick: the old ones aged, the new ones appended at age
 * 0, newest kept when over the cap. A lost life or a new level wipes the
 * slate, so nothing floats over a respawn.
 */
export function stepEffects(
  effects: readonly Effect[],
  events: readonly GameEvent[],
  state: GameState,
  seed: number,
): Effect[] {
  const reset = events.some((e) => e.type === "lifeLost" || e.type === "levelStarted");
  const next = [...(reset ? [] : ageEffects(effects)), ...effectsFor(events, state, seed)];
  return next.length > MAX_EFFECTS ? next.slice(next.length - MAX_EFFECTS) : next;
}
