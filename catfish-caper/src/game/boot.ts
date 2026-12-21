/**
 * The production wiring: the real engine, renderer, audio, content, storage
 * and input sources, handed to `createRunner`. The runner itself never imports
 * a concrete collaborator, so its tests can pass fakes; this file is the one
 * place the real ones meet. The React shell calls `bootGame` from an effect
 * and calls the returned `dispose` from its cleanup (StrictMode runs both
 * twice in development, so everything here is idempotent to tear down).
 */
import * as engine from "@/engine";
import { createAudio, type GameAudio } from "@/audio";
import { GUIDE_PAGES, LEVEL_CLEAR_LINES, STORY_PAGES, ZONE_NAMES, mazeForLevel } from "@/content";
import { createLocalHighScores } from "@/adapters/localStorage/highScores";
import { createLocalSettings } from "@/adapters/localStorage/settings";
import { createGamepad, createInputHub, createKeyboard, type TouchSource } from "@/input";
import { hitTest, renderFrame } from "@/render";
import type { SettingsPort } from "@/ports/settings";

import { createAnnouncer } from "./announcer";
import { installDebug } from "./debug";
import { createRunner, type EngineApi, type Runner, type RunnerContent } from "./runner";

export const GAME_ENGINE: EngineApi = {
  createGame: engine.createGame,
  step: engine.step,
  advanceLevel: engine.advanceLevel,
  autopilot: engine.autopilot,
  hud: engine.hud,
  parseMaze: engine.parseMaze,
  tuningFor: engine.tuningFor,
};

export const GAME_CONTENT: RunnerContent = {
  storyPages: STORY_PAGES,
  guidePages: GUIDE_PAGES,
  levelClearLines: LEVEL_CLEAR_LINES,
  levelInfo: (level) => {
    const def = mazeForLevel(level);
    return { zone: def.zone, mazeName: def.name };
  },
  zoneName: (zone) => ZONE_NAMES[zone],
  mazeForLevel,
};

/** Every method a quiet no-op: the game runs without sound if audio cannot start. */
export const SILENT_AUDIO: GameAudio = {
  unlock() {},
  unlocked: false,
  handleEvents() {},
  ui() {},
  music() {},
  ambience() {},
  setVolumes() {},
  suspend() {},
  resume() {},
  dispose() {},
};

function audioOrSilence(): GameAudio {
  try {
    return createAudio();
  } catch {
    return SILENT_AUDIO;
  }
}

export interface BootOptions {
  readonly window: Window;
  readonly touch: TouchSource;
  readonly settings?: SettingsPort;
  /** The `aria-live` region the announcer writes into. */
  readonly liveRegion: () => HTMLElement | null;
}

export interface BootedGame {
  readonly runner: Runner;
  dispose(): void;
}

export function bootGame(options: BootOptions): BootedGame {
  const win = options.window;
  const keyboard = createKeyboard(win);
  keyboard.attach();
  const input = createInputHub([keyboard, createGamepad(), options.touch]);
  const reducedMotion = win.matchMedia?.("(prefers-reduced-motion: reduce)");

  const runner = createRunner({
    engine: GAME_ENGINE,
    renderer: { renderFrame, hitTest },
    audio: audioOrSilence(),
    settings: options.settings ?? createLocalSettings(),
    highScores: createLocalHighScores(),
    content: GAME_CONTENT,
    input,
    vibrate: (ms) => {
      try {
        win.navigator.vibrate?.(ms);
      } catch {
        /* unsupported (every iPhone): haptics are a progressive enhancement */
      }
    },
    announce: createAnnouncer(options.liveRegion),
    prefersReducedMotion: () => reducedMotion?.matches ?? false,
  });

  const detach = runner.attach(win);
  const uninstallDebug = installDebug(runner);
  runner.start();

  let disposed = false;
  return {
    runner,
    dispose() {
      if (disposed) return;
      disposed = true;
      uninstallDebug();
      detach();
      keyboard.detach();
      runner.dispose();
    },
  };
}
