/**
 * The runner (SPEC §5): the seam between the pure engine and the browser.
 *
 * Everything below this file is deterministic and knows nothing about time,
 * canvases or keyboards; everything above it is presentation. The runner has
 * four jobs:
 *
 * 1. **Decide when a tick happens.** A fixed 60 Hz accumulator fed by
 *    `requestAnimationFrame` timestamps. Catch-up is clamped to 5 ticks and
 *    the excess is dropped, so a backgrounded tab resumes where it was rather
 *    than replaying seconds of play (super-smash's `matchRunner`, lane 03
 *    §2.1). Game speed (100/85/70%, D17) scales the time fed in, never the
 *    tick, so every rule stays a whole number of ticks.
 * 2. **Decide what each tick sees.** The input hub is drained exactly once a
 *    tick. In play its direction and A feed `engine.step`; everywhere else
 *    they become intents for the scene machine.
 * 3. **Fan out what happened.** A tick's `GameEvent`s go to audio, effects,
 *    haptics, the announcer and the scene machine — events, never state
 *    diffs (SPEC §4.2).
 * 4. **Paint.** Every animation frame builds a `FrameView` (the scene, plus
 *    the previous and current states and `alpha` for interpolation) and hands
 *    it to `renderFrame`.
 *
 * Every collaborator is injected (`RunnerDeps`), so the tests drive it with a
 * fake engine, renderer, audio, clock and storage, and assert the drive rather
 * than the arithmetic. Game state never enters React: the shell only creates,
 * attaches and disposes this object.
 */
import type {
  BonusKind,
  Dir,
  GameEvent,
  GameState,
  Hud,
  LevelTuning,
  Maze,
  MazeDef,
  StepInput,
  StepResult,
  SharkKind,
  Tile,
} from "@/engine";
import type { NewGameOptions } from "@/engine";
import type { GameAudio, MusicTrack } from "@/audio";
import type { TickInput } from "@/input/types";
import type { HighScoreEntry, HighScorePort } from "@/ports/highScores";
import type { Settings, SettingsPort } from "@/ports/settings";
import type { Effect, FrameView, HitTarget, PlayView } from "@/render/scene";

import { announcementFor } from "./announcer";
import * as cheats from "./cheats";
import { stepEffects } from "./effects";
import {
  INITIAL_SCENE,
  attractRuns,
  gameRuns,
  inputDrivesGame,
  reduceScene,
  sceneView,
  type SceneAction,
  type SceneCommand,
  type SceneContent,
  type SceneEnv,
  type SceneIntent,
  type SceneState,
} from "./scenes";

/* ------------------------------------------------------------ constants -- */

/** 60 Hz, expressed once (SPEC §3.1). */
export const FRAME_MS = 1000 / 60;

/** The most ticks one animation frame may run: the spiral-of-death cap. */
export const MAX_CATCHUP_TICKS = 5;

/**
 * Slack when asking "is a whole tick due?". Timestamps are doubles, and a
 * frame exactly 1/60 s after the last one can measure a hair short of
 * `FRAME_MS` (16.66666666666663 vs …67); without this the loop would run no
 * tick on that frame and two on the next, a visible stutter on a 60 Hz screen.
 */
const TICK_EPSILON_MS = 1e-3;

/** The first attract demo's seed; it is fixed, so the first demo always looks the same. */
export const ATTRACT_SEED = 0xc47f15;

/**
 * The n-th attract demo of this session (from 0): the first is the fixed
 * ATTRACT_SEED game in the first maze; each later one takes the next zone's
 * first maze and a seed stepped from it, so leaving the title alone shows a
 * different game each time. The shell picks this, not the engine.
 */
export function attractGame(run: number): { seed: number; level: number } {
  const n = Math.max(0, Math.floor(run));
  return { seed: (ATTRACT_SEED + Math.imul(n, 0x9e3779b1)) >>> 0, level: 1 + 2 * (n % 4) };
}

/** SPEC §9: vibrate 30 ms on a catch and 15 ms on a shark eaten. */
export const HAPTIC_CATCH_MS = 30;
export const HAPTIC_SHARK_MS = 15;

/* ----------------------------------------------------------------- deps -- */

/** As much of `@/engine` as the runner calls, so tests can pass a fake. */
export interface EngineApi {
  createGame(options: NewGameOptions): GameState;
  step(state: GameState, maze: Maze, input: StepInput): StepResult;
  advanceLevel(state: GameState, maze: Maze): GameState;
  autopilot(state: GameState, maze: Maze): Dir | null;
  hud(state: GameState): Hud;
  parseMaze(def: MazeDef): Maze;
  tuningFor(level: number): LevelTuning;
}

export interface RendererApi {
  renderFrame(ctx: CanvasRenderingContext2D, frame: FrameView): void;
  hitTest(frame: FrameView, x: number, y: number): HitTarget | null;
}

export interface RunnerContent extends SceneContent {
  mazeForLevel(level: number): MazeDef;
}

export interface InputHubLike {
  drain(): TickInput;
  reset(): void;
}

/** The animation clock. Real: `performance.now` and `requestAnimationFrame`. */
export interface FrameClock {
  now(): number;
  request(callback: (now: number) => void): number;
  cancel(handle: number): void;
}

export interface RunnerDeps {
  readonly engine: EngineApi;
  readonly renderer: RendererApi;
  readonly audio: GameAudio;
  readonly settings: SettingsPort;
  readonly highScores: HighScorePort;
  readonly content: RunnerContent;
  readonly input: InputHubLike;
  readonly clock?: FrameClock;
  /** A fresh seed per game. Real: `Math.random` (the shell may use it; the engine may not). */
  readonly newSeed?: () => number;
  /** Today as YYYY-MM-DD, for a recorded score. */
  readonly today?: () => string;
  /** `navigator.vibrate`, where it exists. */
  readonly vibrate?: (ms: number) => void;
  /** Writes into the `aria-live` region. */
  readonly announce?: (text: string) => void;
  /** `prefers-reduced-motion: reduce`, for EFFECTS AUTO (SPEC §8.7). */
  readonly prefersReducedMotion?: () => boolean;
}

/** One running game: the live one, or the attract demo. */
interface Session {
  state: GameState;
  prev: GameState;
  maze: Maze;
  effects: Effect[];
  /** Bubble treasures collected this game, oldest first (SPEC §8.4's HUD row). */
  treasures: BonusKind[];
}

export interface Runner {
  /** Starts the animation loop. Idempotent. */
  start(): void;
  /** Stops the loop; the state stays. */
  stop(): void;
  /** Stops everything and lets go of the canvas. Idempotent. */
  dispose(): void;
  /** The context the shell scaled to device pixels, or null while there is none. */
  setContext(ctx: CanvasRenderingContext2D | null): void;
  /** Runs `n` ticks now, whatever the clock says, then paints. */
  advance(n: number): void;
  paint(): void;
  /** A tap at a LOGICAL screen point (0..216 × 0..272). */
  tap(x: number, y: number): void;
  /** Focus lost or tab hidden: pause the game (it never auto-resumes). */
  blur(): void;
  /** The tab became hidden or visible again. */
  visibility(hidden: boolean): void;
  /** Listens for blur, visibility and the first gesture (audio unlock). Returns a detach. */
  attach(win: Window): () => void;
  /** Debug pause: the clock stops feeding ticks; `advance` still works. */
  freeze(on: boolean): void;
  readonly frozen: boolean;
  setAutopilot(on: boolean): void;
  readonly autopilot: boolean;
  readonly scene: SceneState;
  readonly game: GameState | null;
  readonly maze: Maze | null;
  readonly settings: Settings;
  readonly lastFrame: FrameView | null;
  readonly ticks: number;
  /** True when a tap on the field should be read as a swipe, not a menu tap. */
  readonly playing: boolean;
  /** Replaces the live game's state (debug cheats). Throws with no game. */
  edit(fn: (state: GameState, maze: Maze, engine: EngineApi) => GameState): void;
}

const realClock: FrameClock = {
  now: () => performance.now(),
  request: (cb) => requestAnimationFrame(cb),
  cancel: (h) => cancelAnimationFrame(h),
};

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The track each screen wants (SPEC §8.8); null for silence. */
export function musicFor(scene: SceneState): MusicTrack | null {
  const s = scene.screen;
  switch (s.kind) {
    case "title":
      // SPEC §7.1: the demo plays silently.
      return s.attract === null ? "title" : null;
    case "story":
    case "guide":
    case "highScores":
      return "title";
    case "options":
      return s.back ? null : "title";
    case "zoneCard":
      return null;
    case "play":
      if (s.over) return "gameOver";
      if (s.pause !== null || s.clear) return null;
      return "reef";
    case "nameEntry":
      return "highScore";
  }
}

/** The menu intents one tick's input stands for (everything but play). */
export function intentsFrom(input: TickInput): SceneIntent[] {
  const out: SceneIntent[] = [];
  if (input.menuDir) out.push({ kind: "dir", dir: input.menuDir });
  if (input.a) out.push({ kind: "a" });
  if (input.b) out.push({ kind: "b" });
  if (input.start) out.push({ kind: "start" });
  return out;
}

export function createRunner(deps: RunnerDeps): Runner {
  const { engine, renderer, audio, content } = deps;
  const clock = deps.clock ?? realClock;
  const newSeed = deps.newSeed ?? (() => Math.floor(Math.random() * 0x100000000));
  const today = deps.today ?? todayIso;

  let scene: SceneState = INITIAL_SCENE;
  let game: Session | null = null;
  let attract: Session | null = null;
  /** How many attract demos have started this session (each plays a different game). */
  let attractRun = 0;
  let settings: Settings = deps.settings.read();
  let scores: HighScoreEntry[] = deps.highScores.read();
  let ctx: CanvasRenderingContext2D | null = null;
  let lastFrame: FrameView | null = null;
  let music: MusicTrack | null | undefined = undefined;
  let autopilotOn = false;
  let frozen = false;
  let running = false;
  let disposed = false;
  let handle = 0;
  let last = 0;
  let acc = 0;
  let ticks = 0;
  let effectSeed = 0;
  const mazes = new Map<string, Maze>();

  audio.setVolumes(volumes(settings));
  const unsubscribe = deps.settings.subscribe((next) => {
    settings = next;
    audio.setVolumes(volumes(next));
  });

  function volumes(s: Settings) {
    return { sfx: s.sfxVolume / 10, music: s.musicVolume / 10 };
  }

  function reduceEffects(): boolean {
    if (settings.reduceEffects === "on") return true;
    if (settings.reduceEffects === "off") return false;
    return deps.prefersReducedMotion?.() ?? false;
  }

  function env(): SceneEnv {
    return {
      settings,
      content,
      reduceEffects: reduceEffects(),
      qualifies: (score) => deps.highScores.qualifies(score),
    };
  }

  function mazeFor(level: number): Maze {
    const def = content.mazeForLevel(level);
    let maze = mazes.get(def.id);
    if (!maze) {
      maze = engine.parseMaze(def);
      mazes.set(def.id, maze);
    }
    return maze;
  }

  function newSession(seed: number, level = 1): Session {
    const maze = mazeFor(level);
    const state = engine.createGame({ seed, maze });
    return { state, prev: state, maze, effects: [], treasures: [] };
  }

  /* -------------------------------------------------------- dispatch -- */

  function dispatch(action: SceneAction): void {
    const result = reduceScene(scene, action, env());
    scene = result.scene;
    for (const command of result.commands) run(command);
  }

  function run(command: SceneCommand): void {
    switch (command.type) {
      case "newGame":
        game = newSession(newSeed() >>> 0);
        deps.input.reset();
        break;
      case "advanceLevel":
        if (game) {
          const maze = mazeFor(game.state.level + 1);
          const state = engine.advanceLevel(game.state, maze);
          game = { state, prev: state, maze, effects: [], treasures: game.treasures };
        }
        break;
      case "endGame":
        game = null;
        autopilotOn = false;
        break;
      case "startAttract":
        try {
          const demo = attractGame(attractRun++);
          attract = newSession(demo.seed, demo.level);
        } catch {
          // No maze or no engine yet: the title simply shows no demo, and the
          // scene's own timer brings it back.
          attract = null;
        }
        break;
      case "stopAttract":
        attract = null;
        break;
      case "saveSettings":
        deps.settings.write({ ...settings, ...command.patch });
        settings = { ...settings, ...command.patch };
        break;
      case "recordScore": {
        const result = deps.highScores.record({
          name: command.name,
          score: command.score,
          level: command.level,
          date: today(),
        });
        scores = deps.highScores.read();
        dispatch({ type: "scoreRecorded", rank: result.rank });
        break;
      }
      case "resetScores":
        deps.highScores.reset();
        scores = deps.highScores.read();
        break;
      case "ui":
        audio.ui(command.sound);
        break;
      case "announce":
        deps.announce?.(command.text);
        break;
    }
  }

  /* ------------------------------------------------------------ tick -- */

  function stepSession(session: Session, input: StepInput): readonly GameEvent[] {
    const result = engine.step(session.state, session.maze, input);
    session.prev = session.state;
    session.state = result.state;
    session.effects = stepEffects(session.effects, result.events, result.state, effectSeed++);
    for (const event of result.events) {
      if (event.type === "bonusEaten") session.treasures = [...session.treasures, event.kind].slice(-6);
    }
    return result.events;
  }

  function onGameEvents(events: readonly GameEvent[]): void {
    if (events.length === 0) return;
    audio.handleEvents(events);
    for (const event of events) {
      if (settings.haptics && deps.vibrate) {
        if (event.type === "catCaught") deps.vibrate(HAPTIC_CATCH_MS);
        else if (event.type === "sharkEaten") deps.vibrate(HAPTIC_SHARK_MS);
      }
      const text = announcementFor(event);
      if (text) deps.announce?.(text);
    }
    dispatch({ type: "events", source: "game", events });
  }

  function tick(): void {
    ticks++;
    const input = deps.input.drain();

    // 1. Route the input: the engine's while playing, the scene's otherwise.
    const drives = inputDrivesGame(scene);
    if (drives) {
      if (input.start) dispatch({ type: "intent", intent: { kind: "start" } });
    } else {
      for (const intent of intentsFrom(input)) dispatch({ type: "intent", intent });
    }

    // 2. The live game.
    if (game && gameRuns(scene)) {
      const session = game;
      const stepInput: StepInput = autopilotOn
        ? { dir: engine.autopilot(session.state, session.maze), ink: false }
        : drives && inputDrivesGame(scene)
          ? { dir: input.dir, ink: input.a }
          : { dir: null, ink: false };
      onGameEvents(stepSession(session, stepInput));
    }

    // 3. The attract demo: the autopilot plays, and it makes no sound.
    if (attract && attractRuns(scene)) {
      const demo = attract;
      const events = stepSession(demo, { dir: engine.autopilot(demo.state, demo.maze), ink: false });
      if (events.length > 0) dispatch({ type: "events", source: "attract", events });
    }

    // 4. The scene's own clock (typewriters, timers, transitions).
    dispatch({ type: "tick" });

    // 5. Sound that follows state rather than events.
    syncMusic();
    syncAmbience();
  }

  function syncMusic(): void {
    const track = musicFor(scene);
    if (track !== music) {
      music = track;
      audio.music(track);
    }
  }

  function syncAmbience(): void {
    if (game && inputDrivesGame(scene) && game.state.phase === "playing") {
      const hud = engine.hud(game.state);
      const total = game.state.crumbsTotal;
      audio.ambience({
        playing: true,
        crumbsLeft: total > 0 ? game.state.crumbsLeft / total : 0,
        dazed: hud.dazed,
        dazeEnding: hud.dazeFlashing,
      });
    } else {
      audio.ambience({ playing: false, crumbsLeft: 1, dazed: false, dazeEnding: false });
    }
  }

  /* ----------------------------------------------------------- paint -- */

  function playView(session: Session, alpha: number): PlayView {
    return {
      state: session.state,
      prev: session.prev,
      alpha,
      maze: session.maze,
      hiScore: Math.max(scores[0]?.score ?? 0, session.state.score),
      frame: scene.frame,
      effects: session.effects,
      reduceEffects: reduceEffects(),
      treasures: session.treasures,
    };
  }

  function buildFrame(alpha: number): FrameView {
    return sceneView(scene, {
      play: game ? playView(game, alpha) : null,
      attract: attract ? playView(attract, alpha) : null,
      settings,
      highScores: scores,
      content,
      reduceEffects: reduceEffects(),
    });
  }

  function paint(alpha: number): void {
    const frame = buildFrame(alpha);
    lastFrame = frame;
    if (ctx) renderer.renderFrame(ctx, frame);
  }

  /* ------------------------------------------------------------ loop -- */

  function loop(now: number): void {
    if (!running) return;
    handle = clock.request(loop);
    const elapsed = Math.max(0, now - last);
    last = now;
    if (!frozen) {
      // Clamp the time fed in, not the ticks owed: a stall is forgiven, not deferred.
      acc += Math.min((elapsed * settings.speed) / 100, FRAME_MS * MAX_CATCHUP_TICKS);
      let ran = 0;
      while (acc >= FRAME_MS - TICK_EPSILON_MS && ran < MAX_CATCHUP_TICKS) {
        tick();
        acc -= FRAME_MS;
        ran++;
      }
      if (acc >= FRAME_MS) acc %= FRAME_MS;
      if (acc < 0) acc = 0;
    }
    paint(frozen ? 0 : acc / FRAME_MS);
  }

  function blur(): void {
    deps.input.reset();
    dispatch({ type: "blur" });
    syncMusic();
  }

  const runner: Runner = {
    start() {
      if (running || disposed) return;
      running = true;
      last = clock.now();
      acc = 0;
      handle = clock.request(loop);
    },
    stop() {
      running = false;
      if (handle) clock.cancel(handle);
      handle = 0;
    },
    dispose() {
      if (disposed) return;
      runner.stop();
      disposed = true;
      ctx = null;
      unsubscribe();
      audio.dispose();
    },
    setContext(next) {
      ctx = next;
      if (ctx && lastFrame) renderer.renderFrame(ctx, lastFrame);
    },
    advance(n) {
      for (let i = 0; i < n; i++) tick();
      paint(0);
    },
    paint() {
      paint(0);
    },
    tap(x, y) {
      if (inputDrivesGame(scene)) return;
      const frame = lastFrame ?? buildFrame(0);
      dispatch({ type: "intent", intent: { kind: "tap", target: renderer.hitTest(frame, x, y) } });
    },
    blur,
    visibility(hidden) {
      if (hidden) {
        blur();
        audio.suspend();
      } else {
        audio.resume();
        // Whatever time passed while hidden is not owed.
        last = clock.now();
        acc = 0;
      }
    },
    attach(win) {
      const onBlur = () => blur();
      const onVisibility = () => runner.visibility(win.document.visibilityState === "hidden");
      const unlock = () => audio.unlock();
      // A touch's pointerdown is not a user activation in Chromium (its
      // pointerup and touchend are), so a phone's first tap would otherwise
      // stay silent. unlock() is idempotent, so listening to all is free.
      const gestures = ["keydown", "pointerdown", "pointerup", "touchend"] as const;
      win.addEventListener("blur", onBlur);
      win.document.addEventListener("visibilitychange", onVisibility);
      for (const g of gestures) win.addEventListener(g, unlock);
      return () => {
        win.removeEventListener("blur", onBlur);
        win.document.removeEventListener("visibilitychange", onVisibility);
        for (const g of gestures) win.removeEventListener(g, unlock);
      };
    },
    freeze(on) {
      frozen = on;
      if (!on) {
        last = clock.now();
        acc = 0;
      }
    },
    get frozen() {
      return frozen;
    },
    setAutopilot(on) {
      autopilotOn = on;
    },
    get autopilot() {
      return autopilotOn;
    },
    get scene() {
      return scene;
    },
    get game() {
      return game?.state ?? null;
    },
    get maze() {
      return game?.maze ?? null;
    },
    get settings() {
      return settings;
    },
    get lastFrame() {
      return lastFrame;
    },
    get ticks() {
      return ticks;
    },
    get playing() {
      return inputDrivesGame(scene);
    },
    edit(fn) {
      if (!game) throw new Error("runner: there is no game to edit");
      const state = fn(game.state, game.maze, engine);
      game = { ...game, state, prev: state };
    },
  };
  return runner;
}

/* ---------------------------------------------------------- debug cheats -- */

/** The cheats the debug handle exposes, bound to a runner. */
export function runnerCheats(runner: Runner) {
  return {
    setLives: (n: number) => runner.edit((s) => cheats.setLives(s, n)),
    setScore: (n: number) => runner.edit((s) => cheats.setScore(s, n)),
    clearFood: (leave = 0) => runner.edit((s, m) => cheats.clearFood(s, m, leave)),
    placeCat: (tile: Tile, dir?: Dir) => runner.edit((s, m) => cheats.placeCat(s, m, tile, dir)),
    placeShark: (kind: SharkKind, tile: Tile, dir?: Dir) =>
      runner.edit((s, m) => cheats.placeShark(s, m, kind, tile, dir)),
    daze: () => runner.edit((s, _m, e) => cheats.daze(s, e.tuningFor(s.level))),
  };
}
