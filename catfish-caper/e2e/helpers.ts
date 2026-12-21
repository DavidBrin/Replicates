import { expect, type Page } from "@playwright/test";

/**
 * Keys, storage keys, selectors and the debug handle's shape, re-declared
 * rather than imported from `src/` — for the house reason: an e2e suite that
 * imports the app's own constants cannot tell you the app still works, only
 * that it is self-consistent. Rename a binding in `src/` and these tests
 * should go red, which they only do if the string lives here too.
 *
 * Every spec drives the game through `(window as unknown as DebugWindow).__catfishDebug`, which the e2e
 * build inlines with `NEXT_PUBLIC_CATFISH_DEBUG=1` (`playwright.config.ts`).
 * Specs assert simulation truth (engine state, the scene machine's screen),
 * not pixels, and step ticks by hand instead of sleeping: a loaded machine
 * stretches a `waitForTimeout(150)` into fewer simulated ticks than 150 ms
 * holds, and a key let go late lands on a different tick each run.
 */

export const ROUTES = { home: "/" } as const;

/** SPEC §9 bindings, by `KeyboardEvent.code`. */
export const KEYS = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  a: "KeyX",
  b: "KeyZ",
  start: "Enter",
} as const;

export const STORAGE = {
  settings: "catfish-caper:settings:v1",
  scores: "catfish-caper:scores:v1",
} as const;

export const SEL = {
  shell: '[data-testid="game-shell"]',
  ready: '[data-testid="game-shell"][data-ready="true"]',
  screen: '[data-testid="screen"]',
  dpad: '[data-testid="dpad"]',
  btnA: '[data-testid="btn-a"]',
  btnB: '[data-testid="btn-b"]',
  btnStart: '[data-testid="btn-start"]',
  announcer: '[data-testid="announcer"]',
} as const;

export type Dir = "up" | "down" | "left" | "right";
export type ScreenKind = "title" | "story" | "zoneCard" | "play" | "options" | "guide" | "nameEntry" | "highScores";

export interface Tile {
  x: number;
  y: number;
}

/** The slice of engine state the specs read. */
export interface DebugState {
  level: number;
  phase: "ready" | "playing" | "caught" | "fainting" | "cleared" | "over";
  score: number;
  lives: number;
  crumbsLeft: number;
  catnipLeft: number;
  cat: { pos: { x: number; y: number }; dir: Dir; ink: number };
  sharks: { kind: string; status: string; dazed: boolean; pos: { x: number; y: number } }[];
  daze: { ticksLeft: number; chain: number };
}

export interface DebugScene {
  frame: number;
  screen: { kind: ScreenKind; [key: string]: unknown };
  transition: { kind: string } | null;
}

/** The parts of a parsed maze the specs read. */
export interface DebugMaze {
  width: number;
  height: number;
  cells: ("wall" | "path" | "door" | "den")[];
  catnipTiles: number[];
  catStart: Tile;
}

export interface DebugHandle {
  scene(): DebugScene;
  state(): DebugState | null;
  maze(): DebugMaze | null;
  settings(): Record<string, unknown>;
  ticks(): number;
  pause(): void;
  step(n?: number): void;
  resume(): void;
  paused(): boolean;
  setAutopilot(on: boolean): void;
  tap(x: number, y: number): void;
  cheat: {
    setLives(n: number): void;
    setScore(n: number): void;
    clearFood(leave?: number): void;
    placeCat(tile: Tile, dir?: Dir): void;
    placeShark(kind: string, tile: Tile, dir?: Dir): void;
    daze(): void;
  };
}

/**
 * `window` as the e2e build has it. A cast rather than a `declare global`:
 * the app declares the same global with its own types, and both are compiled
 * by one tsconfig. The cast is erased before Playwright ships a function to
 * the page, so it costs nothing there.
 */
export interface DebugWindow {
  __catfishDebug?: DebugHandle;
}

/** Loads the page and waits until the shell is listening and the handle exists. */
export async function boot(page: Page, options: { fresh?: boolean } = {}): Promise<void> {
  if (options.fresh ?? true) {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("cc-e2e-cleared")) {
        localStorage.clear();
        sessionStorage.setItem("cc-e2e-cleared", "1");
      }
    });
  }
  await page.goto(ROUTES.home);
  await page.locator(SEL.ready).waitFor();
  await page.waitForFunction(() => Boolean((window as unknown as DebugWindow).__catfishDebug));
}

export async function pause(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.pause());
}

export async function step(page: Page, n = 1): Promise<void> {
  await page.evaluate((count) => (window as unknown as DebugWindow).__catfishDebug?.step(count), n);
}

export async function screenKind(page: Page): Promise<ScreenKind> {
  return page.evaluate(() => {
    const d = (window as unknown as DebugWindow).__catfishDebug;
    if (!d) throw new Error("__catfishDebug is not installed");
    return d.scene().screen.kind;
  });
}

export async function readScene(page: Page): Promise<DebugScene> {
  return page.evaluate(() => {
    const d = (window as unknown as DebugWindow).__catfishDebug;
    if (!d) throw new Error("__catfishDebug is not installed");
    return d.scene();
  });
}

export async function readState(page: Page): Promise<DebugState> {
  const state = await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.state() ?? null);
  if (!state) throw new Error("no game is running");
  return state;
}

/** Steps one tick at a time until the screen is `kind`, or fails after `max` ticks. */
export async function stepUntilScreen(page: Page, kind: ScreenKind, max = 900): Promise<void> {
  const reached = await page.evaluate(
    ({ kind, max }) => {
      const d = (window as unknown as DebugWindow).__catfishDebug;
      if (!d) throw new Error("__catfishDebug is not installed");
      for (let i = 0; i < max; i++) {
        if (d.scene().screen.kind === kind && !d.scene().transition) return true;
        d.step(1);
      }
      return d.scene().screen.kind === kind;
    },
    { kind, max },
  );
  expect(reached, `reached the ${kind} screen within ${max} ticks`).toBe(true);
}

/** Steps until the live game's phase is `phase`. */
export async function stepUntilPhase(page: Page, phase: DebugState["phase"], max = 900): Promise<void> {
  const reached = await page.evaluate(
    ({ phase, max }) => {
      const d = (window as unknown as DebugWindow).__catfishDebug;
      if (!d) throw new Error("__catfishDebug is not installed");
      for (let i = 0; i < max; i++) {
        if (d.state()?.phase === phase) return true;
        d.step(1);
      }
      return d.state()?.phase === phase;
    },
    { phase, max },
  );
  expect(reached, `reached the ${phase} phase within ${max} ticks`).toBe(true);
}

/** A real key press, then one tick so the latched press is consumed. */
export async function press(page: Page, code: string): Promise<void> {
  await page.keyboard.press(code);
  await step(page, 1);
}

/** Holds a real key for exactly `ticks` simulated ticks. */
export async function hold(page: Page, code: string, ticks: number): Promise<void> {
  await page.keyboard.down(code);
  await step(page, ticks);
  await page.keyboard.up(code);
}

/**
 * Title → menu → NEW GAME → (story skipped) → zone card → play, through real
 * key presses, with the clock paused so every step is deterministic. Ends
 * with the game in `playing`.
 */
export async function startGame(page: Page): Promise<void> {
  await pause(page);
  await press(page, KEYS.start); // PRESS START → menu
  await press(page, KEYS.start); // NEW GAME
  await step(page, 40); // the bubbles transition
  if ((await screenKind(page)) === "story") await press(page, KEYS.start); // skip the story
  await stepUntilScreen(page, "play");
  await stepUntilPhase(page, "playing");
}

/** The tile index → tile. */
export function tileOf(maze: DebugMaze, index: number): Tile {
  return { x: index % maze.width, y: Math.floor(index / maze.width) };
}

export const TILE_UNITS = 480;

export function catTile(state: DebugState): Tile {
  return { x: Math.floor(state.cat.pos.x / TILE_UNITS), y: Math.floor(state.cat.pos.y / TILE_UNITS) };
}

/** An open path tile next to `tile`, and the direction from it back to `tile`. */
export function approachTo(maze: DebugMaze, tile: Tile): { from: Tile; dir: Dir } {
  const options: [Tile, Dir][] = [
    [{ x: tile.x + 1, y: tile.y }, "left"],
    [{ x: tile.x - 1, y: tile.y }, "right"],
    [{ x: tile.x, y: tile.y + 1 }, "up"],
    [{ x: tile.x, y: tile.y - 1 }, "down"],
  ];
  for (const [from, dir] of options) {
    if (from.x < 0 || from.y < 0 || from.x >= maze.width || from.y >= maze.height) continue;
    if (maze.cells[from.y * maze.width + from.x] === "path") return { from, dir };
  }
  throw new Error(`no open approach to (${tile.x}, ${tile.y})`);
}
