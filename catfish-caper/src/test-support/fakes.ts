/**
 * Fakes for the shell's tests: a scriptable engine, a recording audio, a
 * hand-cranked animation clock, a queued input hub, in-memory ports and
 * small content. The runner takes every collaborator as an injected
 * dependency precisely so these can stand in — the shell's tests assert the
 * *drive* (who is called, when, with what), not the rules, which the engine
 * slice tests on its own.
 */
import { vi } from "vitest";

import { insertScore, qualifiesIn } from "@/adapters/localStorage/highScores";
import {
  SHARK_ORDER,
  parseMaze,
  type GameEvent,
  type GameState,
  type LevelTuning,
  type MazeDef,
  type SharkKind,
  type SharkState,
  type StepInput,
} from "@/engine";
import { FIXTURE_MAZE } from "@/engine/testing/fixtures";
import type { GameAudio } from "@/audio";
import { NO_TICK_INPUT, type TickInput } from "@/input/types";
import { DEFAULT_HIGH_SCORES, type HighScoreEntry, type HighScorePort } from "@/ports/highScores";
import { DEFAULT_SETTINGS, type Settings, type SettingsPort } from "@/ports/settings";
import type { EngineApi, FrameClock, RunnerContent } from "@/game/runner";

/* ---------------------------------------------------------------- state -- */

function shark(kind: SharkKind, x: number): SharkState {
  return {
    kind,
    status: kind === "hunter" ? "active" : "den",
    pos: { x: x * 480 + 240, y: 10 * 480 + 240 },
    dir: "left",
    carry: 0,
    dazed: false,
    planned: "left",
    reverse: false,
    flick: 0,
    grace: 0,
    dotCounter: 0,
    revive: 0,
    blind: false,
  };
}

/** A whole, plausible `GameState` on the fixture maze; override what a test cares about. */
export function fakeState(over: Partial<GameState> = {}): GameState {
  const maze = parseMaze(FIXTURE_MAZE);
  const food = maze.cells.map(() => 0);
  for (const i of [...maze.crumbTiles, ...maze.catnipTiles]) food[i] = 1;
  return {
    version: 1,
    seed: 1,
    rng: 1,
    level: 1,
    mazeId: maze.id,
    phase: "ready",
    phaseTicks: 0,
    levelTicks: 0,
    score: 0,
    lives: 3,
    extraLivesAwarded: 0,
    food,
    crumbsLeft: maze.crumbTiles.length,
    catnipLeft: maze.catnipTiles.length,
    crumbsTotal: maze.crumbTiles.length,
    cat: {
      pos: { x: maze.catStart.x * 480 + 240, y: maze.catStart.y * 480 + 240 },
      dir: "left",
      carry: 0,
      moving: true,
      wantDir: null,
      wantTicks: 0,
      eatPause: 0,
      ink: 1,
    },
    sharks: SHARK_ORDER.map((k, i) => shark(k, 11 + i)),
    wave: { mode: "patrol", index: 0, ticksLeft: 360 },
    daze: { ticksLeft: 0, chain: 0 },
    frenzy: 0,
    release: { useGlobal: false, globalCount: 0, idleTicks: 0, holdTicks: 0 },
    ink: null,
    bonus: null,
    bonusesSpawned: 0,
    caughtBy: null,
    ...over,
  };
}

/* --------------------------------------------------------------- engine -- */

export interface FakeEngine extends EngineApi {
  /** Events the next `step` returns (then cleared). */
  queue(...events: GameEvent[]): void;
  /** Every input `step` saw, in order. */
  readonly inputs: StepInput[];
  readonly step: ReturnType<typeof vi.fn<EngineApi["step"]>>;
  readonly createGame: ReturnType<typeof vi.fn<EngineApi["createGame"]>>;
  readonly advanceLevel: ReturnType<typeof vi.fn<EngineApi["advanceLevel"]>>;
  readonly autopilot: ReturnType<typeof vi.fn<EngineApi["autopilot"]>>;
}

const TUNING: LevelTuning = {
  level: 1,
  catSpeed: 90,
  catDazeSpeed: 95,
  sharkSpeed: 82,
  sharkDazedSpeed: 50,
  sharkSlowSpeed: 48,
  sharkReturnSpeed: 150,
  frenzy1Speed: 90,
  frenzy2Speed: 95,
  frenzyFraction: 0.1,
  dazeTicks: 420,
  dazeWarnTicks: 90,
  waves: [360, 1080],
  releaseDots: [0, 15, 30],
  idleReleaseTicks: 240,
  bonusKind: "shell",
  bonusPoints: 100,
};

/**
 * Steps advance `phaseTicks` and `levelTicks`, flip `ready` to `playing`, and
 * apply a few events to the state (score from `sharkEaten`, `over` on
 * `gameOver`, `cleared` on `levelCleared`) so the runner sees coherent data.
 */
export function createFakeEngine(): FakeEngine {
  let pending: GameEvent[] = [];
  const inputs: StepInput[] = [];
  const engine = {
    inputs,
    queue(...events: GameEvent[]) {
      pending.push(...events);
    },
    createGame: vi.fn<EngineApi["createGame"]>((o) =>
      fakeState({ seed: o.seed, rng: o.seed, mazeId: o.maze.id, level: o.level ?? 1 }),
    ),
    step: vi.fn<EngineApi["step"]>((state, _maze, input) => {
      inputs.push(input);
      const events = pending;
      pending = [];
      let next: GameState = {
        ...state,
        phase: state.phase === "ready" ? "playing" : state.phase,
        phaseTicks: state.phaseTicks + 1,
        levelTicks: state.levelTicks + 1,
      };
      for (const e of events) {
        if (e.type === "sharkEaten") next = { ...next, score: next.score + e.points };
        if (e.type === "gameOver") next = { ...next, phase: "over" };
        if (e.type === "levelCleared") next = { ...next, phase: "cleared" };
      }
      return { state: next, events };
    }),
    advanceLevel: vi.fn<EngineApi["advanceLevel"]>((state, maze) => ({
      ...state,
      level: state.level + 1,
      mazeId: maze.id,
      phase: "ready",
      phaseTicks: 0,
      levelTicks: 0,
    })),
    autopilot: vi.fn<EngineApi["autopilot"]>(() => "up"),
    hud: (state: GameState) => ({
      score: state.score,
      lives: state.lives,
      level: state.level,
      ink: state.cat.ink,
      crumbsLeft: state.crumbsLeft,
      dazed: state.daze.ticksLeft > 0,
      dazeFlashing: state.daze.ticksLeft > 0 && state.daze.ticksLeft <= 90,
    }),
    parseMaze,
    tuningFor: (level: number) => ({ ...TUNING, level }),
  };
  return engine as FakeEngine;
}

/* ---------------------------------------------------------------- audio -- */

export type FakeAudio = { [K in keyof GameAudio]: GameAudio[K] extends (...a: never[]) => unknown ? ReturnType<typeof vi.fn> & GameAudio[K] : GameAudio[K] };

export function createFakeAudio(): FakeAudio {
  return {
    unlock: vi.fn(),
    unlocked: false,
    handleEvents: vi.fn(),
    ui: vi.fn(),
    music: vi.fn(),
    ambience: vi.fn(),
    setVolumes: vi.fn(),
    suspend: vi.fn(),
    resume: vi.fn(),
    dispose: vi.fn(),
  } as FakeAudio;
}

/* ---------------------------------------------------------------- clock -- */

export interface FakeClock extends FrameClock {
  /** Deliver one animation frame at absolute time `t` ms. */
  frame(t: number): void;
  readonly pending: number;
  time: number;
}

export function createFakeClock(start = 1000): FakeClock {
  let callbacks = new Map<number, (now: number) => void>();
  let next = 1;
  const clock: FakeClock = {
    time: start,
    now: () => clock.time,
    request(cb) {
      const id = next++;
      callbacks.set(id, cb);
      return id;
    },
    cancel(id) {
      callbacks.delete(id);
    },
    frame(t) {
      clock.time = t;
      const due = callbacks;
      callbacks = new Map();
      for (const cb of due.values()) cb(t);
    },
    get pending() {
      return callbacks.size;
    },
  };
  return clock;
}

/* ---------------------------------------------------------------- input -- */

export interface FakeInput {
  drain(): TickInput;
  reset: ReturnType<typeof vi.fn<() => void>>;
  /** Inputs for the next ticks, one each; then nothing. */
  push(...inputs: Partial<TickInput>[]): void;
  /** Held on every tick after the queue empties. */
  hold(input: Partial<TickInput> | null): void;
  readonly drained: number;
}

export function createFakeInput(): FakeInput {
  const queue: TickInput[] = [];
  let held: TickInput = NO_TICK_INPUT;
  let drained = 0;
  return {
    drain() {
      drained++;
      return queue.shift() ?? held;
    },
    reset: vi.fn<() => void>(),
    push(...inputs) {
      for (const i of inputs) queue.push({ ...NO_TICK_INPUT, ...i });
    },
    hold(input) {
      held = input ? { ...NO_TICK_INPUT, ...input } : NO_TICK_INPUT;
    },
    get drained() {
      return drained;
    },
  };
}

/* ---------------------------------------------------------------- ports -- */

export function createMemorySettings(initial: Partial<Settings> = {}): SettingsPort & { current: Settings } {
  const listeners = new Set<(s: Settings) => void>();
  const port = {
    current: { ...DEFAULT_SETTINGS, ...initial },
    read: () => port.current,
    write(next: Settings) {
      port.current = next;
      for (const l of listeners) l(next);
    },
    subscribe(listener: (s: Settings) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener) as unknown as void;
    },
  };
  return port;
}

export function createMemoryHighScores(
  initial: readonly HighScoreEntry[] = DEFAULT_HIGH_SCORES,
): HighScorePort & { entries: HighScoreEntry[] } {
  const port = {
    entries: [...initial],
    read: () => [...port.entries],
    qualifies: (score: number) => qualifiesIn(port.entries, score),
    record(entry: HighScoreEntry) {
      const result = insertScore(port.entries, entry);
      port.entries = result.entries;
      return result;
    },
    reset() {
      port.entries = [...DEFAULT_HIGH_SCORES];
    },
  };
  return port;
}

/* -------------------------------------------------------------- content -- */

export const FAKE_CONTENT: RunnerContent = {
  storyPages: [
    ["ONCE UPON A TIDE", "A CAT GREW A TAIL."],
    ["SHE SWAM FOR KRILL."],
  ],
  guidePages: [
    { subject: "cat", title: "TIDBIT", boxes: [["THIS IS YOU."], ["SWIM WITH THE ARROWS."]] },
    { subject: "hunter", title: "GNASH", boxes: [["HE CHASES YOU."]] },
  ],
  levelClearLines: [["WELL SWUM!"], ["THE REEF IS CLEAN."]],
  levelInfo: (level: number) => ({
    zone: (["shallows", "kelp", "wreck", "trench"] as const)[Math.floor((level - 1) / 2) % 4] ?? "shallows",
    mazeName: `MAZE ${level}`,
  }),
  zoneName: (zone) => zone.toUpperCase(),
  mazeForLevel: (level: number): MazeDef => ({ ...FIXTURE_MAZE, id: `fixture-${Math.floor((level - 1) / 2) % 4}` }),
};
