/**
 * The scene machine (SPEC §5, §7): the single place screen flow lives.
 *
 * `reduceScene(scene, action, env)` is a pure reducer. It takes the current
 * `SceneState`, one action — a player intent, a tick, a batch of engine
 * events, the result of recording a score, or a lost focus — and the
 * read-only environment (settings, content, whether a score qualifies), and
 * returns the next `SceneState` plus a list of `SceneCommand`s for the runner
 * to carry out (start a game, save settings, play a UI blip…). It never
 * touches the engine state, storage, audio or the clock itself: those belong
 * to the runner, which owns the engine state only while a game exists.
 *
 * `sceneView(scene, data)` turns the state into the `FrameView` the renderer
 * draws, given the per-frame data only the runner has (the interpolated play
 * view, the high-score rows).
 *
 * The flow, edge by edge (SPEC §7; `scenes.test.ts` walks every one):
 *
 *   title ──A/START──► title menu ──B──► title
 *   title (20 s idle) ──► attract (autopilot, DEMO) ──any input / its game ends──► title
 *   menu NEW GAME ──first time──► story ──end/skip──► zone card
 *   menu NEW GAME ──seen story──► zone card ──1.5 s or A──► play
 *   play ──START──► pause (RESUME, OPTIONS ──► options ──► pause, QUIT ──► title)
 *   play ──focus lost──► pause
 *   play ──level cleared──► clear text box ──A or 3 s──► next zone card
 *   play ──game over──► GAME OVER box ──► name entry (if it qualifies) ──► high scores ──► title
 *                                     └─► high scores ──► title
 *   menu FIELD GUIDE ──► guide ──B──► menu;  HIGH SCORES ──► table ──A/B──► menu
 *   menu OPTIONS ──► options (RESET SCORES asks twice) ──B/BACK──► menu
 */
import type { GameEvent, ZoneId, Dir } from "@/engine";
import type { GuidePage } from "@/content/text";
import type { UiSound } from "@/audio";
import type { HighScoreEntry } from "@/ports/highScores";
import type { GameSpeed, Settings } from "@/ports/settings";
import {
  NAME_GRID,
  NAME_MAX,
  type DialogBox,
  type FrameView,
  type HitTarget,
  type MenuItem,
  type MenuView,
  type PlayView,
  type Scene,
  type Transition,
} from "@/render/scene";

/* --------------------------------------------------------------- timing -- */

/** SPEC §7.1: the title goes to attract mode after 20 s without input. */
export const ATTRACT_IDLE_TICKS = 20 * 60;
/** A demo runs at most this long before the title comes back. */
export const ATTRACT_MAX_TICKS = 30 * 60;
/** SPEC §7.3: the zone card shows for about 1.5 s. */
export const ZONE_CARD_TICKS = 90;
/** SPEC §8.6: a transition runs 24–36 ticks; the scene swaps half-way. */
export const TRANSITION_TICKS = 30;
/** SPEC §8.6: the maze flashes for 2 s before the clear text box opens. */
export const CLEAR_FLASH_TICKS = 120;
/** SPEC §7.4: the clear text box continues on its own after 3 s. */
export const CLEAR_AUTO_TICKS = 180;
/** The GAME OVER box ignores presses this long, so a mashed ink button can't skip it. */
export const OVER_HOLD_TICKS = 30;
/** …and continues on its own after this long. */
export const OVER_AUTO_TICKS = 240;
/** SPEC §8.5: the typewriter shows one character every 2 ticks. */
export const TICKS_PER_CHAR = 2;
/** A typewriter blip every this many ticks while text is appearing. */
const TEXT_BLIP_TICKS = 4;

/** The name an empty name entry records (SPEC §7.5). */
export const DEFAULT_NAME = "TIDBIT";

/* ---------------------------------------------------------------- state -- */

/** A text box's typewriter: ticks since it opened, and whether A revealed it all. */
export interface Typewriter {
  readonly t: number;
  readonly full: boolean;
}

export type ResetConfirm = "none" | "armed" | "done";

export type PlayScreen = {
  readonly kind: "play";
  readonly level: number;
  /** The pause menu's cursor, or null when not paused. */
  readonly pause: number | null;
  /** Set from `levelCleared`: the flash, then the clear line's text box. */
  readonly clear: { readonly ticks: number; readonly line: number; readonly full: boolean } | null;
  /** Set from `gameOver`: the GAME OVER text box. */
  readonly over: { readonly ticks: number; readonly score: number; readonly full: boolean } | null;
};

export type Screen =
  | {
      readonly kind: "title";
      /** The main menu's cursor, or null while "PRESS START" shows. */
      readonly menu: number | null;
      /** Ticks without input (drives attract mode). */
      readonly idle: number;
      /** Ticks into the attract demo, or null when none runs. */
      readonly attract: number | null;
    }
  | { readonly kind: "story"; readonly page: number; readonly type: Typewriter }
  | {
      readonly kind: "zoneCard";
      readonly level: number;
      readonly zone: ZoneId;
      readonly mazeName: string;
      readonly ticks: number;
    }
  | PlayScreen
  | {
      readonly kind: "options";
      readonly index: number;
      readonly confirm: ResetConfirm;
      /** Where BACK goes: the title menu, or this paused game. */
      readonly back: PlayScreen | null;
    }
  | { readonly kind: "guide"; readonly page: number; readonly box: number; readonly type: Typewriter }
  | {
      readonly kind: "nameEntry";
      readonly score: number;
      readonly level: number;
      readonly name: string;
      readonly col: number;
      readonly row: number;
    }
  | {
      readonly kind: "highScores";
      /** The row just entered, which blinks; null for none (or not yet known). */
      readonly highlight: number | null;
      /** Came from the main menu (back to it) or from a finished game (back to the title). */
      readonly from: "menu" | "game";
    };

export type ScreenKind = Screen["kind"];

export interface TransitionState {
  readonly kind: Transition["kind"];
  readonly tick: number;
  /** The screen to swap to half-way, or null once swapped. */
  readonly next: Screen | null;
  /** Commands that run at the swap (start the game behind the curtain, not before it). */
  readonly onSwap: readonly SceneCommand[];
}

export interface SceneState {
  /** A free-running clock in ticks (blinks, bobbing, the cursor). */
  readonly frame: number;
  readonly screen: Screen;
  readonly transition: TransitionState | null;
}

export const INITIAL_SCENE: SceneState = {
  frame: 0,
  screen: { kind: "title", menu: null, idle: 0, attract: null },
  transition: null,
};

/* ------------------------------------------------------ actions, output -- */

export type SceneIntent =
  | { readonly kind: "dir"; readonly dir: Dir }
  | { readonly kind: "a" }
  | { readonly kind: "b" }
  | { readonly kind: "start" }
  /** A tap on the canvas, already hit-tested against the frame it landed on. */
  | { readonly kind: "tap"; readonly target: HitTarget | null };

export type SceneAction =
  | { readonly type: "intent"; readonly intent: SceneIntent }
  | { readonly type: "tick" }
  | { readonly type: "events"; readonly source: "game" | "attract"; readonly events: readonly GameEvent[] }
  /** The runner recorded the score name entry asked for; `rank` is -1 if it missed. */
  | { readonly type: "scoreRecorded"; readonly rank: number }
  /** The window lost focus or the tab was hidden (SPEC §5: pause, never auto-resume). */
  | { readonly type: "blur" };

export type SceneCommand =
  /** Create a level-1 game (behind the curtain). */
  | { readonly type: "newGame" }
  /** Move the cleared game on to the next level's maze. */
  | { readonly type: "advanceLevel" }
  /** Drop the game: quit, or it ended. */
  | { readonly type: "endGame" }
  | { readonly type: "startAttract" }
  | { readonly type: "stopAttract" }
  | { readonly type: "saveSettings"; readonly patch: Partial<Settings> }
  | { readonly type: "recordScore"; readonly name: string; readonly score: number; readonly level: number }
  | { readonly type: "resetScores" }
  | { readonly type: "ui"; readonly sound: UiSound }
  | { readonly type: "announce"; readonly text: string };

export interface SceneResult {
  readonly scene: SceneState;
  readonly commands: readonly SceneCommand[];
}

/** Everything the reducer reads but does not own. */
export interface SceneContent {
  readonly storyPages: readonly (readonly string[])[];
  readonly guidePages: readonly GuidePage[];
  readonly levelClearLines: readonly (readonly string[])[];
  /** The zone and the maze's display name a level is played on. */
  levelInfo(level: number): { readonly zone: ZoneId; readonly mazeName: string };
  /** The zone's display name, for the announcer. */
  zoneName(zone: ZoneId): string;
}

export interface SceneEnv {
  readonly settings: Settings;
  readonly content: SceneContent;
  /** SPEC §8.7: text boxes show their text at once. */
  readonly reduceEffects: boolean;
  /** Would `score` enter the high-score table? */
  qualifies(score: number): boolean;
}

/* ---------------------------------------------------------------- menus -- */

export const MAIN_MENU = [
  { id: "newGame", label: "NEW GAME" },
  { id: "guide", label: "FIELD GUIDE" },
  { id: "scores", label: "HIGH SCORES" },
  { id: "options", label: "OPTIONS" },
] as const;

export const PAUSE_MENU = [
  { id: "resume", label: "RESUME" },
  { id: "options", label: "OPTIONS" },
  { id: "quit", label: "QUIT" },
] as const;

export const OPTION_ROWS = ["sfx", "music", "touch", "effects", "speed", "vibrate", "reset", "back"] as const;
export type OptionRow = (typeof OPTION_ROWS)[number];

const SPEEDS: readonly GameSpeed[] = [100, 85, 70];
const EFFECTS: readonly Settings["reduceEffects"][] = ["auto", "off", "on"];
const EFFECTS_LABEL: Readonly<Record<Settings["reduceEffects"], string>> = { auto: "AUTO", off: "FULL", on: "LESS" };

function optionItems(settings: Settings, confirm: ResetConfirm): MenuItem[] {
  return [
    { id: "sfx", label: "SFX", value: String(settings.sfxVolume), adjustable: true },
    { id: "music", label: "MUSIC", value: String(settings.musicVolume), adjustable: true },
    { id: "touch", label: "TOUCH", value: settings.touch === "dpad" ? "DPAD" : "SWIPE", adjustable: true },
    { id: "effects", label: "EFFECTS", value: EFFECTS_LABEL[settings.reduceEffects], adjustable: true },
    { id: "speed", label: "SPEED", value: `${settings.speed}%`, adjustable: true },
    { id: "vibrate", label: "VIBRATE", value: settings.haptics ? "ON" : "OFF", adjustable: true },
    {
      id: "reset",
      label: "RESET SCORES",
      ...(confirm === "armed" ? { value: "SURE?" } : confirm === "done" ? { value: "DONE" } : {}),
    },
    { id: "back", label: "BACK" },
  ];
}

function cycle<T>(options: readonly T[], current: T, delta: number): T {
  const i = Math.max(0, options.indexOf(current));
  return options[(i + delta + options.length) % options.length] as T;
}

/** The settings change one left/right press on an option row makes, or null if it changes nothing. */
export function adjustOption(row: OptionRow, settings: Settings, delta: -1 | 1): Partial<Settings> | null {
  const clampVolume = (v: number) => Math.min(10, Math.max(0, v + delta));
  switch (row) {
    case "sfx": {
      const next = clampVolume(settings.sfxVolume);
      return next === settings.sfxVolume ? null : { sfxVolume: next };
    }
    case "music": {
      const next = clampVolume(settings.musicVolume);
      return next === settings.musicVolume ? null : { musicVolume: next };
    }
    case "touch":
      return { touch: settings.touch === "dpad" ? "swipe" : "dpad" };
    case "effects":
      return { reduceEffects: cycle(EFFECTS, settings.reduceEffects, delta) };
    case "speed":
      return { speed: cycle(SPEEDS, settings.speed, delta) };
    case "vibrate":
      return { haptics: !settings.haptics };
    default:
      return null;
  }
}

/* -------------------------------------------------------------- helpers -- */

function textLength(lines: readonly string[]): number {
  return lines.reduce((n, line) => n + line.length, 0);
}

/** Characters a typewriter shows (SPEC §8.5; all at once with reduced effects, §8.7). */
export function shownChars(type: Typewriter, lines: readonly string[], reduceEffects: boolean): number {
  const total = textLength(lines);
  if (type.full || reduceEffects) return total;
  return Math.min(total, Math.floor(type.t / TICKS_PER_CHAR));
}

function typing(type: Typewriter, lines: readonly string[], env: SceneEnv): boolean {
  return shownChars(type, lines, env.reduceEffects) < textLength(lines);
}

const FRESH: Typewriter = { t: 0, full: false };

function advanceType(type: Typewriter, lines: readonly string[], env: SceneEnv, out: SceneCommand[]): Typewriter {
  const next = { t: type.t + 1, full: type.full };
  if (typing(type, lines, env) && type.t % TEXT_BLIP_TICKS === 0) out.push({ type: "ui", sound: "text" });
  return next;
}

function wrap(index: number, length: number): number {
  return ((index % length) + length) % length;
}

const TITLE: Screen = { kind: "title", menu: null, idle: 0, attract: null };

function titleMenu(index: number): Screen {
  return { kind: "title", menu: index, idle: 0, attract: null };
}

function zoneCard(level: number, env: SceneEnv): Screen {
  const info = env.content.levelInfo(level);
  return { kind: "zoneCard", level, zone: info.zone, mazeName: info.mazeName, ticks: 0 };
}

function playScreen(level: number): PlayScreen {
  return { kind: "play", level, pause: null, clear: null, over: null };
}

function storyLines(env: SceneEnv, page: number): readonly string[] {
  return env.content.storyPages[page] ?? [];
}

function guideLines(env: SceneEnv, page: number, box: number): readonly string[] {
  return env.content.guidePages[page]?.boxes[box] ?? [];
}

function clearLines(env: SceneEnv, line: number): readonly string[] {
  return env.content.levelClearLines[line] ?? ["LEVEL CLEAR!"];
}

function overLines(score: number): readonly string[] {
  return ["GAME OVER", `SCORE ${score}`];
}

/* -------------------------------------------------------------- reducer -- */

/**
 * The working state of one reduction: the next scene so far and the commands
 * it has asked for. Each handler returns a new `Step`; nothing is mutated but
 * the local `commands` list, which never escapes before it is frozen into the
 * result.
 */
interface Step {
  readonly scene: SceneState;
  readonly commands: SceneCommand[];
}

function withScreen(step: Step, screen: Screen): Step {
  return { scene: { ...step.scene, screen }, commands: step.commands };
}

function begin(step: Step, kind: Transition["kind"], next: Screen, onSwap: readonly SceneCommand[] = []): Step {
  if (step.scene.transition) return step;
  return { scene: { ...step.scene, transition: { kind, tick: 0, next, onSwap } }, commands: step.commands };
}

function emit(step: Step, ...commands: SceneCommand[]): Step {
  step.commands.push(...commands);
  return step;
}

export function reduceScene(scene: SceneState, action: SceneAction, env: SceneEnv): SceneResult {
  let step: Step = { scene, commands: [] };
  switch (action.type) {
    case "tick":
      step = onTick(step, env);
      break;
    case "intent":
      // Nothing listens while the curtain is moving: a press mid-transition
      // would act on a screen the player can no longer see.
      if (!scene.transition) step = onIntent(step, action.intent, env);
      break;
    case "events":
      step = onEvents(step, action.source, action.events, env);
      break;
    case "scoreRecorded":
      if (scene.screen.kind === "highScores") {
        step = withScreen(step, { ...scene.screen, highlight: action.rank >= 0 ? action.rank : null });
      }
      break;
    case "blur":
      step = onBlur(step);
      break;
  }
  return { scene: step.scene, commands: step.commands };
}

/* ---------------------------------------------------------------- ticks -- */

function onTick(step: Step, env: SceneEnv): Step {
  step = { scene: { ...step.scene, frame: step.scene.frame + 1 }, commands: step.commands };
  step = tickTransition(step);
  const screen = step.scene.screen;
  switch (screen.kind) {
    case "title":
      return tickTitle(step, screen);
    case "story":
      return withScreen(step, { ...screen, type: advanceType(screen.type, storyLines(env, screen.page), env, step.commands) });
    case "guide":
      return withScreen(step, {
        ...screen,
        type: advanceType(screen.type, guideLines(env, screen.page, screen.box), env, step.commands),
      });
    case "zoneCard": {
      const next = withScreen(step, { ...screen, ticks: screen.ticks + 1 });
      return screen.ticks + 1 >= ZONE_CARD_TICKS ? begin(next, "wipe", playScreen(screen.level)) : next;
    }
    case "play":
      return tickPlay(step, screen, env);
    default:
      return step;
  }
}

function tickTransition(step: Step): Step {
  const tr = step.scene.transition;
  if (!tr) return step;
  const tick = tr.tick + 1;
  let screen = step.scene.screen;
  let next = tr.next;
  if (next && tick >= TRANSITION_TICKS / 2) {
    screen = next;
    next = null;
    step.commands.push(...tr.onSwap);
  }
  const transition = tick >= TRANSITION_TICKS ? null : { ...tr, tick, next, onSwap: next ? tr.onSwap : [] };
  return { scene: { ...step.scene, screen, transition }, commands: step.commands };
}

function tickTitle(step: Step, screen: Extract<Screen, { kind: "title" }>): Step {
  if (screen.attract !== null) {
    const attract = screen.attract + 1;
    if (attract >= ATTRACT_MAX_TICKS) return emit(withScreen(step, TITLE), { type: "stopAttract" });
    return withScreen(step, { ...screen, attract });
  }
  if (step.scene.transition) return step;
  const idle = screen.idle + 1;
  if (idle >= ATTRACT_IDLE_TICKS) {
    return emit(withScreen(step, { kind: "title", menu: null, idle: 0, attract: 0 }), { type: "startAttract" });
  }
  return withScreen(step, { ...screen, idle });
}

function tickPlay(step: Step, screen: PlayScreen, env: SceneEnv): Step {
  if (screen.clear) {
    const ticks = screen.clear.ticks + 1;
    const dialogTicks = ticks - CLEAR_FLASH_TICKS;
    const lines = clearLines(env, screen.clear.line);
    if (dialogTicks > 0 && dialogTicks % TEXT_BLIP_TICKS === 0 && typing({ t: dialogTicks - 1, full: screen.clear.full }, lines, env)) {
      step.commands.push({ type: "ui", sound: "text" });
    }
    const next = withScreen(step, { ...screen, clear: { ...screen.clear, ticks } });
    return dialogTicks >= CLEAR_AUTO_TICKS ? continueAfterClear(next, screen, env) : next;
  }
  if (screen.over) {
    const ticks = screen.over.ticks + 1;
    const next = withScreen(step, { ...screen, over: { ...screen.over, ticks } });
    return ticks >= OVER_AUTO_TICKS ? leaveGameOver(next, screen, env) : next;
  }
  return step;
}

/* --------------------------------------------------------------- events -- */

function onEvents(step: Step, source: "game" | "attract", events: readonly GameEvent[], env: SceneEnv): Step {
  const screen = step.scene.screen;
  if (source === "attract") {
    if (screen.kind !== "title" || screen.attract === null) return step;
    // The demo ends with its game: a clear or a game over brings the title back.
    const ended = events.some((e) => e.type === "gameOver" || e.type === "levelCleared");
    return ended ? emit(withScreen(step, TITLE), { type: "stopAttract" }) : step;
  }
  if (screen.kind !== "play") return step;
  let next: PlayScreen = screen;
  for (const event of events) {
    if (event.type === "levelCleared") {
      const lines = env.content.levelClearLines.length;
      next = { ...next, pause: null, clear: { ticks: 0, line: lines > 0 ? (event.level - 1) % lines : 0, full: false } };
    } else if (event.type === "gameOver") {
      next = { ...next, pause: null, over: { ticks: 0, score: event.score, full: false } };
    }
  }
  return next === screen ? step : withScreen(step, next);
}

function onBlur(step: Step): Step {
  const screen = step.scene.screen;
  if (screen.kind !== "play" || screen.pause !== null || screen.clear || screen.over) return step;
  return emit(withScreen(step, { ...screen, pause: 0 }), { type: "ui", sound: "pause" }, { type: "announce", text: "Paused." });
}

/* -------------------------------------------------------------- intents -- */

/** The menu index a tap names, if it names one. */
function tappedItem(intent: SceneIntent): number | null {
  return intent.kind === "tap" && intent.target?.kind === "menuItem" ? intent.target.index : null;
}

/** A plain "confirm": A, or a tap on a text box / prompt. */
function isAdvance(intent: SceneIntent): boolean {
  return intent.kind === "a" || (intent.kind === "tap" && intent.target?.kind === "advance");
}

function onIntent(step: Step, intent: SceneIntent, env: SceneEnv): Step {
  const screen = step.scene.screen;
  switch (screen.kind) {
    case "title":
      return titleIntent(step, screen, intent, env);
    case "story":
      return storyIntent(step, screen, intent, env);
    case "zoneCard":
      if (isAdvance(intent) || intent.kind === "start") return begin(step, "wipe", playScreen(screen.level));
      return step;
    case "play":
      return playIntent(step, screen, intent, env);
    case "options":
      return optionsIntent(step, screen, intent, env);
    case "guide":
      return guideIntent(step, screen, intent, env);
    case "nameEntry":
      return nameIntent(step, screen, intent);
    case "highScores":
      if (isAdvance(intent) || intent.kind === "b" || intent.kind === "start" || intent.kind === "tap") {
        return emit(withScreen(step, screen.from === "menu" ? titleMenu(2) : TITLE), { type: "ui", sound: "back" });
      }
      return step;
  }
}

function titleIntent(step: Step, screen: Extract<Screen, { kind: "title" }>, intent: SceneIntent, env: SceneEnv): Step {
  if (screen.attract !== null) {
    // SPEC §7.1: any input ends the demo. The press is spent doing so.
    return emit(withScreen(step, TITLE), { type: "stopAttract" });
  }
  if (screen.menu === null) {
    if (intent.kind === "a" || intent.kind === "start" || intent.kind === "tap") {
      return emit(withScreen(step, titleMenu(0)), { type: "ui", sound: "select" });
    }
    return withScreen(step, { ...screen, idle: 0 });
  }
  const tapped = tappedItem(intent);
  if (tapped !== null) return activateMain(withScreen(step, titleMenu(tapped)), tapped, env);
  switch (intent.kind) {
    case "dir":
      if (intent.dir === "up" || intent.dir === "down") {
        const index = wrap(screen.menu + (intent.dir === "up" ? -1 : 1), MAIN_MENU.length);
        return emit(withScreen(step, titleMenu(index)), { type: "ui", sound: "move" });
      }
      return withScreen(step, { ...screen, idle: 0 });
    case "a":
    case "start":
      return activateMain(step, screen.menu, env);
    case "b":
      return emit(withScreen(step, TITLE), { type: "ui", sound: "back" });
    default:
      return withScreen(step, { ...screen, idle: 0 });
  }
}

function activateMain(step: Step, index: number, env: SceneEnv): Step {
  const id = MAIN_MENU[index]?.id;
  switch (id) {
    case "newGame": {
      emit(step, { type: "ui", sound: "select" });
      if (!env.settings.seenStory && env.content.storyPages.length > 0) {
        return begin(step, "bubbles", { kind: "story", page: 0, type: FRESH }, [
          { type: "saveSettings", patch: { seenStory: true } },
        ]);
      }
      return begin(step, "bubbles", zoneCard(1, env), [{ type: "newGame" }, announceLevel(1, env)]);
    }
    case "guide":
      if (env.content.guidePages.length === 0) return emit(step, { type: "ui", sound: "deny" });
      return emit(withScreen(step, { kind: "guide", page: 0, box: 0, type: FRESH }), { type: "ui", sound: "select" });
    case "scores":
      return emit(withScreen(step, { kind: "highScores", highlight: null, from: "menu" }), { type: "ui", sound: "select" });
    case "options":
      return emit(withScreen(step, { kind: "options", index: 0, confirm: "none", back: null }), {
        type: "ui",
        sound: "select",
      });
    default:
      return step;
  }
}

function announceLevel(level: number, env: SceneEnv): SceneCommand {
  const info = env.content.levelInfo(level);
  return { type: "announce", text: `${env.content.zoneName(info.zone)}, ${info.mazeName}. Level ${level}.` };
}

function storyIntent(step: Step, screen: Extract<Screen, { kind: "story" }>, intent: SceneIntent, env: SceneEnv): Step {
  if (intent.kind === "start" || intent.kind === "b") return finishStory(step, env);
  if (!isAdvance(intent)) return step;
  const lines = storyLines(env, screen.page);
  if (typing(screen.type, lines, env)) return withScreen(step, { ...screen, type: { ...screen.type, full: true } });
  if (screen.page + 1 < env.content.storyPages.length) {
    return emit(withScreen(step, { kind: "story", page: screen.page + 1, type: FRESH }), { type: "ui", sound: "select" });
  }
  return finishStory(step, env);
}

function finishStory(step: Step, env: SceneEnv): Step {
  return emit(withScreen(step, zoneCard(1, env)), { type: "ui", sound: "select" }, { type: "newGame" }, announceLevel(1, env));
}

function playIntent(step: Step, screen: PlayScreen, intent: SceneIntent, env: SceneEnv): Step {
  if (screen.pause !== null) return pauseIntent(step, screen, screen.pause, intent);
  if (screen.clear) {
    if (screen.clear.ticks < CLEAR_FLASH_TICKS) return step;
    if (!(isAdvance(intent) || intent.kind === "start" || intent.kind === "tap")) return step;
    const lines = clearLines(env, screen.clear.line);
    const type = { t: screen.clear.ticks - CLEAR_FLASH_TICKS, full: screen.clear.full };
    if (typing(type, lines, env)) return withScreen(step, { ...screen, clear: { ...screen.clear, full: true } });
    return continueAfterClear(step, screen, env);
  }
  if (screen.over) {
    if (screen.over.ticks < OVER_HOLD_TICKS) return step;
    if (!(isAdvance(intent) || intent.kind === "start" || intent.kind === "tap")) return step;
    if (typing({ t: screen.over.ticks, full: screen.over.full }, overLines(screen.over.score), env)) {
      return withScreen(step, { ...screen, over: { ...screen.over, full: true } });
    }
    return leaveGameOver(step, screen, env);
  }
  if (intent.kind === "start") {
    return emit(withScreen(step, { ...screen, pause: 0 }), { type: "ui", sound: "pause" }, { type: "announce", text: "Paused." });
  }
  return step;
}

function continueAfterClear(step: Step, screen: PlayScreen, env: SceneEnv): Step {
  const level = screen.level + 1;
  return begin(step, "flash", zoneCard(level, env), [{ type: "advanceLevel" }, announceLevel(level, env)]);
}

function leaveGameOver(step: Step, screen: PlayScreen, env: SceneEnv): Step {
  const score = screen.over?.score ?? 0;
  if (env.qualifies(score)) {
    return begin(step, "bubbles", { kind: "nameEntry", score, level: screen.level, name: "", col: 0, row: 0 }, [
      { type: "endGame" },
      { type: "announce", text: `New high score, ${score}! Enter your name.` },
    ]);
  }
  return begin(step, "bubbles", { kind: "highScores", highlight: null, from: "game" }, [{ type: "endGame" }]);
}

function pauseIntent(step: Step, screen: PlayScreen, index: number, intent: SceneIntent): Step {
  const tapped = tappedItem(intent);
  if (tapped !== null) return activatePause(step, { ...screen, pause: tapped }, tapped);
  switch (intent.kind) {
    case "dir":
      if (intent.dir === "up" || intent.dir === "down") {
        const next = wrap(index + (intent.dir === "up" ? -1 : 1), PAUSE_MENU.length);
        return emit(withScreen(step, { ...screen, pause: next }), { type: "ui", sound: "move" });
      }
      return step;
    case "a":
      return activatePause(step, screen, index);
    case "start":
    case "b":
      return emit(withScreen(step, { ...screen, pause: null }), { type: "ui", sound: "back" });
    default:
      return step;
  }
}

function activatePause(step: Step, screen: PlayScreen, index: number): Step {
  switch (PAUSE_MENU[index]?.id) {
    case "resume":
      return emit(withScreen(step, { ...screen, pause: null }), { type: "ui", sound: "select" });
    case "options":
      return emit(withScreen(step, { kind: "options", index: 0, confirm: "none", back: { ...screen, pause: 1 } }), {
        type: "ui",
        sound: "select",
      });
    case "quit":
      return begin(emit(step, { type: "ui", sound: "select" }), "bubbles", TITLE, [{ type: "endGame" }]);
    default:
      return step;
  }
}

function optionsIntent(step: Step, screen: Extract<Screen, { kind: "options" }>, intent: SceneIntent, env: SceneEnv): Step {
  const leave = () =>
    emit(withScreen(step, screen.back ?? titleMenu(3)), { type: "ui", sound: "back" });
  const moveTo = (index: number) =>
    withScreen(step, { ...screen, index, confirm: index === screen.index ? screen.confirm : "none" });
  const adjust = (s: Step, index: number, delta: -1 | 1) => {
    const row = OPTION_ROWS[index];
    const patch = row ? adjustOption(row, env.settings, delta) : null;
    if (!patch) return emit(s, { type: "ui", sound: "deny" });
    return emit(s, { type: "saveSettings", patch }, { type: "ui", sound: "move" });
  };
  const activate = (s: Step, index: number) => {
    const row = OPTION_ROWS[index];
    if (row === "back") return leave();
    if (row === "reset") {
      const current = s.scene.screen.kind === "options" ? s.scene.screen.confirm : "none";
      if (current === "armed") {
        return emit(withScreen(s, { ...screen, index, confirm: "done" }), { type: "resetScores" }, { type: "ui", sound: "select" }, {
          type: "announce",
          text: "High scores reset.",
        });
      }
      if (current === "done") return emit(s, { type: "ui", sound: "deny" });
      return emit(withScreen(s, { ...screen, index, confirm: "armed" }), { type: "ui", sound: "deny" });
    }
    return adjust(s, index, 1);
  };

  if (intent.kind === "tap") {
    const target = intent.target;
    if (target?.kind === "menuItem") return activate(moveTo(target.index), target.index);
    if (target?.kind === "menuAdjust") return adjust(moveTo(target.index), target.index, target.delta);
    return step;
  }
  switch (intent.kind) {
    case "dir":
      if (intent.dir === "up" || intent.dir === "down") {
        const index = wrap(screen.index + (intent.dir === "up" ? -1 : 1), OPTION_ROWS.length);
        return emit(moveTo(index), { type: "ui", sound: "move" });
      }
      return adjust(step, screen.index, intent.dir === "left" ? -1 : 1);
    case "a":
      return activate(step, screen.index);
    case "b":
    case "start":
      return leave();
  }
}

function guideIntent(step: Step, screen: Extract<Screen, { kind: "guide" }>, intent: SceneIntent, env: SceneEnv): Step {
  const pages = env.content.guidePages;
  const turn = (page: number) =>
    emit(withScreen(step, { kind: "guide", page, box: 0, type: FRESH }), { type: "ui", sound: "move" });
  if (intent.kind === "b" || intent.kind === "start") {
    return emit(withScreen(step, titleMenu(1)), { type: "ui", sound: "back" });
  }
  // The renderer's page arrows hit-test as an adjust on "the page" (index 0).
  const turnBy =
    intent.kind === "dir" && (intent.dir === "left" || intent.dir === "right")
      ? intent.dir === "left" ? -1 : 1
      : intent.kind === "tap" && intent.target?.kind === "menuAdjust"
        ? intent.target.delta
        : null;
  if (turnBy !== null) {
    const page = screen.page + turnBy;
    return page >= 0 && page < pages.length ? turn(page) : step;
  }
  if (intent.kind === "dir") return step;
  if (!isAdvance(intent) && intent.kind !== "tap") return step;
  const lines = guideLines(env, screen.page, screen.box);
  if (typing(screen.type, lines, env)) return withScreen(step, { ...screen, type: { ...screen.type, full: true } });
  const boxes = pages[screen.page]?.boxes.length ?? 0;
  if (screen.box + 1 < boxes) {
    return emit(withScreen(step, { ...screen, box: screen.box + 1, type: FRESH }), { type: "ui", sound: "select" });
  }
  if (screen.page + 1 < pages.length) return turn(screen.page + 1);
  return emit(withScreen(step, titleMenu(1)), { type: "ui", sound: "back" });
}

const GRID_ROWS = NAME_GRID.length;
const GRID_COLS = NAME_GRID[0]?.length ?? 1;

function endCell(): { col: number; row: number } {
  for (let row = 0; row < GRID_ROWS; row++) {
    const col = NAME_GRID[row]?.indexOf("END") ?? -1;
    if (col >= 0) return { col, row };
  }
  return { col: GRID_COLS - 1, row: GRID_ROWS - 1 };
}

function nameIntent(step: Step, screen: Extract<Screen, { kind: "nameEntry" }>, intent: SceneIntent): Step {
  const confirm = (s: Step) => {
    const name = screen.name.trim() || DEFAULT_NAME;
    return emit(
      withScreen(s, { kind: "highScores", highlight: null, from: "game" }),
      { type: "recordScore", name, score: screen.score, level: screen.level },
      { type: "ui", sound: "select" },
    );
  };
  const erase = (s: Step) =>
    screen.name.length === 0
      ? emit(s, { type: "ui", sound: "deny" })
      : emit(withScreen(s, { ...screen, name: screen.name.slice(0, -1) }), { type: "ui", sound: "back" });
  const press = (s: Step, col: number, row: number) => {
    const at = { ...screen, col, row };
    const cell = NAME_GRID[row]?.[col];
    if (cell === undefined) return s;
    if (cell === "DEL") return erase(withScreen(s, at));
    if (cell === "END") return confirm(s);
    if (screen.name.length >= NAME_MAX) {
      // Full: point at END so the next press finishes, rather than refusing forever.
      return emit(withScreen(s, { ...at, ...endCell() }), { type: "ui", sound: "deny" });
    }
    return emit(withScreen(s, { ...at, name: screen.name + cell }), { type: "ui", sound: "select" });
  };

  switch (intent.kind) {
    case "dir": {
      const dx = intent.dir === "left" ? -1 : intent.dir === "right" ? 1 : 0;
      const dy = intent.dir === "up" ? -1 : intent.dir === "down" ? 1 : 0;
      const col = wrap(screen.col + dx, GRID_COLS);
      const row = wrap(screen.row + dy, GRID_ROWS);
      return emit(withScreen(step, { ...screen, col, row }), { type: "ui", sound: "move" });
    }
    case "a":
      return press(step, screen.col, screen.row);
    case "b":
      return erase(step);
    case "start":
      return confirm(step);
    case "tap":
      if (intent.target?.kind === "nameCell") return press(step, intent.target.col, intent.target.row);
      return step;
  }
}

/* ----------------------------------------------------------------- view -- */

/** What only the runner knows, handed in once per painted frame. */
export interface SceneViewData {
  /** The live game, interpolated; null when no game exists. */
  readonly play: PlayView | null;
  /** The attract demo, interpolated; null when none runs. */
  readonly attract: PlayView | null;
  readonly settings: Settings;
  readonly highScores: readonly HighScoreEntry[];
  readonly content: SceneContent;
  readonly reduceEffects: boolean;
}

function dialog(lines: readonly string[], type: Typewriter, reduceEffects: boolean, more: boolean): DialogBox {
  const shown = shownChars(type, lines, reduceEffects);
  return { lines, shown, more: more && shown >= textLength(lines) };
}

function menuView(items: readonly { id: string; label: string }[], index: number, title?: string): MenuView {
  return { ...(title ? { title } : {}), items: items.map((i) => ({ id: i.id, label: i.label })), index };
}

/** The `Scene` the renderer draws for a screen. */
export function screenView(screen: Screen, frame: number, data: SceneViewData): Scene {
  switch (screen.kind) {
    case "title":
      return {
        kind: "title",
        frame,
        menu:
          screen.menu === null
            ? null
            : {
                items: MAIN_MENU.map((i) => ({
                  id: i.id,
                  label: i.label,
                  ...(i.id === "guide" && data.content.guidePages.length === 0 ? { disabled: true } : {}),
                })),
                index: screen.menu,
              },
        attract: screen.attract !== null ? data.attract : null,
      };
    case "story": {
      const pages = data.content.storyPages;
      return {
        kind: "story",
        frame,
        page: screen.page,
        dialog: dialog(pages[screen.page] ?? [], screen.type, data.reduceEffects, screen.page + 1 < pages.length),
      };
    }
    case "zoneCard":
      return { kind: "zoneCard", frame, zone: screen.zone, mazeName: screen.mazeName, level: screen.level };
    case "play": {
      if (!data.play) return { kind: "title", frame, menu: null, attract: null };
      let overlay: Extract<Scene, { kind: "play" }>["overlay"] = null;
      if (screen.pause !== null) {
        overlay = { kind: "pause", menu: menuView(PAUSE_MENU, screen.pause, "PAUSED") };
      } else if (screen.clear && screen.clear.ticks >= CLEAR_FLASH_TICKS) {
        const lines = data.content.levelClearLines[screen.clear.line] ?? ["LEVEL CLEAR!"];
        const type = { t: screen.clear.ticks - CLEAR_FLASH_TICKS, full: screen.clear.full };
        overlay = { kind: "dialog", dialog: dialog(lines, type, data.reduceEffects, false) };
      } else if (screen.over) {
        const type = { t: screen.over.ticks, full: screen.over.full };
        overlay = { kind: "dialog", dialog: dialog(overLines(screen.over.score), type, data.reduceEffects, false) };
      }
      return { kind: "play", view: data.play, overlay };
    }
    case "options":
      return {
        kind: "options",
        frame,
        menu: { items: optionItems(data.settings, screen.confirm), index: screen.index },
      };
    case "guide": {
      const pages = data.content.guidePages;
      const page = pages[screen.page];
      const boxes = page?.boxes ?? [];
      return {
        kind: "guide",
        frame,
        page: screen.page,
        pages: pages.length,
        subject: page?.subject ?? "cat",
        dialog: dialog(
          boxes[screen.box] ?? [],
          screen.type,
          data.reduceEffects,
          screen.box + 1 < boxes.length || screen.page + 1 < pages.length,
        ),
      };
    }
    case "nameEntry":
      return {
        kind: "nameEntry",
        frame,
        score: screen.score,
        name: screen.name,
        cursor: { col: screen.col, row: screen.row },
      };
    case "highScores":
      return {
        kind: "highScores",
        frame,
        rows: data.highScores.map((e) => ({ name: e.name, score: e.score, level: e.level })),
        highlight: screen.highlight,
      };
  }
}

/** The whole frame: the screen plus any transition over it. */
export function sceneView(scene: SceneState, data: SceneViewData): FrameView {
  const tr = scene.transition;
  return {
    scene: screenView(scene.screen, scene.frame, data),
    transition: tr ? { kind: tr.kind, t: Math.min(1, tr.tick / TRANSITION_TICKS) } : null,
    reduceEffects: data.reduceEffects,
  };
}

/* ------------------------------------------------------- runner queries -- */

/** True when the live game should advance this tick (play, not paused). */
export function gameRuns(scene: SceneState): boolean {
  return scene.screen.kind === "play" && scene.screen.pause === null;
}

/** True when the player's direction and A belong to the engine, not a menu. */
export function inputDrivesGame(scene: SceneState): boolean {
  const s = scene.screen;
  return s.kind === "play" && s.pause === null && s.clear === null && s.over === null && !scene.transition;
}

/** True while the attract demo should advance. */
export function attractRuns(scene: SceneState): boolean {
  return scene.screen.kind === "title" && scene.screen.attract !== null;
}
