/**
 * Helpers for the engine's rule tests: build a state, put actors where a test
 * needs them, and step it while collecting events. States are plain data, so
 * these are ordinary object spreads; nothing here is used by the game.
 */
import { tileCentre } from "../grid";
import { parseMaze } from "../maze";
import { createGame } from "../state";
import { step } from "../step";
import {
  NO_INPUT,
  type CatState,
  type GameEvent,
  type GameState,
  type Maze,
  type MazeDef,
  type SharkKind,
  type SharkState,
  type StepInput,
  type Tile,
} from "../types";

export interface Scenario {
  readonly maze: Maze;
  readonly state: GameState;
}

/** A game on `def` already in `playing`, skipping the ready pause. */
export function playing(def: MazeDef, options: { seed?: number; level?: number; lives?: number } = {}): Scenario {
  const maze = parseMaze(def);
  const state = createGame({ seed: options.seed ?? 1, maze, level: options.level, lives: options.lives });
  return { maze, state: { ...state, phase: "playing", phaseTicks: 0 } };
}

/** `state` with the cat's fields replaced; `tile` puts her on that tile's centre. */
export function withCat(state: GameState, patch: Partial<CatState> & { tile?: Tile }): GameState {
  const { tile, ...rest } = patch;
  return { ...state, cat: { ...state.cat, ...(tile ? { pos: tileCentre(tile) } : {}), ...rest } };
}

/** `state` with one shark's fields replaced; `tile` puts it on that tile's centre. */
export function withShark(state: GameState, kind: SharkKind, patch: Partial<SharkState> & { tile?: Tile }): GameState {
  const { tile, ...rest } = patch;
  return {
    ...state,
    sharks: state.sharks.map((s) => (s.kind === kind ? { ...s, ...(tile ? { pos: tileCentre(tile) } : {}), ...rest } : s)),
  };
}

/** Parks every shark but those listed in the den, out of play (no releases while parked: revive keeps them home). */
export function parkSharks(state: GameState, except: readonly SharkKind[] = []): GameState {
  return {
    ...state,
    sharks: state.sharks.map((s) =>
      except.includes(s.kind) ? s : { ...s, status: "den", planned: null, revive: 1_000_000, dazed: false },
    ),
  };
}

/**
 * Empties the board's food layer but leaves the counters alone, so the cat
 * can swim anywhere without eating (no eat pauses, no counters) while the
 * level still has food "left" and never clears.
 */
export function noFood(state: GameState): GameState {
  return { ...state, food: state.food.map(() => 0) };
}

export interface Run {
  readonly state: GameState;
  readonly events: GameEvent[];
  /** Every state after each step, first to last. */
  readonly states: GameState[];
}

/** Steps `n` ticks with a fixed input (or one chosen per tick). */
export function run(
  scenario: Scenario,
  n: number,
  input: StepInput | ((state: GameState, tick: number) => StepInput) = NO_INPUT,
): Run {
  let state = scenario.state;
  const events: GameEvent[] = [];
  const states: GameState[] = [];
  for (let i = 0; i < n; i++) {
    const r = step(state, scenario.maze, typeof input === "function" ? input(state, i) : input);
    events.push(...r.events);
    state = r.state;
    states.push(state);
  }
  return { state, events, states };
}

/** Steps until `done` holds (or `limit` ticks pass); returns the run so far. */
export function runUntil(
  scenario: Scenario,
  done: (state: GameState, events: readonly GameEvent[]) => boolean,
  limit = 10_000,
  input: StepInput | ((state: GameState, tick: number) => StepInput) = NO_INPUT,
): Run & { ticks: number } {
  let state = scenario.state;
  const events: GameEvent[] = [];
  const states: GameState[] = [];
  for (let i = 0; i < limit; i++) {
    const r = step(state, scenario.maze, typeof input === "function" ? input(state, i) : input);
    events.push(...r.events);
    state = r.state;
    states.push(state);
    if (done(state, r.events)) return { state, events, states, ticks: i + 1 };
  }
  return { state, events, states, ticks: limit };
}

export function shark(state: GameState, kind: SharkKind): SharkState {
  const found = state.sharks.find((s) => s.kind === kind);
  if (found === undefined) throw new Error(`no ${kind}`);
  return found;
}

export function eventsOf<T extends GameEvent["type"]>(events: readonly GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}
