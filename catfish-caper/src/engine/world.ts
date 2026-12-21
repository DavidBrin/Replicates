/**
 * The scratch copy one `step` works on. `step` never mutates its input
 * (SPEC §4.2 rule 4): it copies every object it might change into a `World`
 * once, lets the rule modules edit that copy in place, and hands it back as
 * the new `GameState`. `food` is the one big array, so it is copied only on a
 * tick that eats (SPEC §10).
 */
import type {
  BonusState,
  CatState,
  DazeState,
  GameEvent,
  GameState,
  LevelTuning,
  Maze,
  ReleaseState,
  SharkState,
  WaveState,
} from "./types";

export type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export type MutableCat = Mutable<CatState>;
export type MutableShark = Mutable<SharkState>;
export type MutableBonus = Mutable<BonusState>;

export interface World extends Omit<Mutable<GameState>, "cat" | "sharks" | "wave" | "daze" | "release" | "bonus"> {
  cat: MutableCat;
  sharks: MutableShark[];
  wave: Mutable<WaveState>;
  daze: Mutable<DazeState>;
  release: Mutable<ReleaseState>;
  bonus: MutableBonus | null;
}

/** Everything a rule module needs besides the world: read-only inputs and the event sink. */
export interface Ctx {
  readonly maze: Maze;
  readonly tuning: LevelTuning;
  readonly events: GameEvent[];
  /** True once `world.food` is this tick's own copy. */
  foodOwned: boolean;
  /** Set by the cat's step when it ate a crumb this tick (drives the den counters). */
  crumbEaten: boolean;
}

export function toWorld(state: GameState): World {
  return {
    ...state,
    cat: { ...state.cat },
    sharks: state.sharks.map((s) => ({ ...s })),
    wave: { ...state.wave },
    daze: { ...state.daze },
    release: { ...state.release },
    bonus: state.bonus === null ? null : { ...state.bonus },
  };
}

/** Clears one tile's food, copying the array first if this tick has not yet. */
export function clearFood(world: World, ctx: Ctx, index: number): void {
  if (!ctx.foodOwned) {
    world.food = world.food.slice();
    ctx.foodOwned = true;
  }
  (world.food as number[])[index] = 0;
}
